#!/usr/bin/env python3
"""id.wayne-apps.online —— 最小统一身份服务（零第三方依赖）。

只做四件事：
  1. /authorize  签发一次性授权码（授权码 + PKCE S256）
  2. /api/token  用授权码换短期 access token
  3. /api/me     子应用读取身份与权限
  4. /logout     服务端销毁会话

页面视觉与门户 www.wayne-apps.online 统一（自适应 03 普鲁士蓝晒 / 01 和纸木刻 / 02 黑曜石三套主题）。
底层表结构与 JSON 契约保持兼容，确保已接入子应用无感升级。
"""
import base64
import hashlib
import hmac
import html
import json
import os
import re
import secrets
import sqlite3
import time
import urllib.error
import urllib.parse
import urllib.request

TOKEN_TTL = 900          # access token 15 分钟
CODE_TTL = 60            # 授权码 1 分钟
SESSION_TTL = 30 * 86400
OAUTH_STATE_TTL = 600    # 外部 OAuth 登录态 10 分钟
COOKIE = "id_sid"
OAUTH_STATE_COOKIE = "id_oauth_state"
PORTAL_URL = os.environ.get("ID_PORTAL_URL", "https://wayne-apps.online/").rstrip("/") + "/"
PORTAL_EDITIONS = [
    ("woodblock-atelier", "01 · 和纸木刻"),
    ("kinetic-obsidian", "02 · 黑曜石工作台"),
    ("cyanotype-archive", "03 · 普鲁士蓝晒"),
    ("cassette-riso", "04 · 卡带孔版"),
]
PORTAL_EDITION_IDS = {eid for eid, _ in PORTAL_EDITIONS}
DEFAULT_PORTAL_EDITION = "cassette-riso"
PORTAL_THEME_COLORS = {
    "cyanotype-archive": "#0E3A6E",
    "woodblock-atelier": "#F4F8FB",
    "kinetic-obsidian": "#090a0d",
    "cassette-riso": "#F6F2E9",
}

# ---------------------------------------------------------------- schema

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  sub TEXT UNIQUE NOT NULL,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT,
  name TEXT,
  role TEXT NOT NULL DEFAULT 'resident',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS apartments (
  id INTEGER PRIMARY KEY,
  building TEXT NOT NULL, unit TEXT NOT NULL, floor INTEGER NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'empty',
  UNIQUE(building, unit)
);
CREATE TABLE IF NOT EXISTS residents (
  user_id INTEGER PRIMARY KEY,
  resident_no INTEGER UNIQUE NOT NULL,
  apartment_id INTEGER,
  joined_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'living'
);
CREATE TABLE IF NOT EXISTS windows (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  state TEXT NOT NULL DEFAULT 'OPEN',
  opens_at INTEGER, closes_at INTEGER,
  quota INTEGER, used INTEGER NOT NULL DEFAULT 0, note TEXT
);
CREATE TABLE IF NOT EXISTS clients (
  id TEXT PRIMARY KEY, name TEXT, redirect_uri TEXT NOT NULL,
  required_tier INTEGER NOT NULL DEFAULT 2, secret TEXT
);
CREATE TABLE IF NOT EXISTS codes (
  code TEXT PRIMARY KEY, client_id TEXT NOT NULL, user_id INTEGER NOT NULL,
  challenge TEXT NOT NULL, redirect_uri TEXT NOT NULL,
  expires_at INTEGER NOT NULL, used_at INTEGER
);
CREATE TABLE IF NOT EXISTS tokens (
  token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, client_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL, revoked_at INTEGER
);
CREATE TABLE IF NOT EXISTS sessions (
  sid_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL,
  expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS seq (name TEXT PRIMARY KEY, value INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY, at INTEGER NOT NULL, user_id INTEGER,
  action TEXT NOT NULL, detail TEXT
);
CREATE TABLE IF NOT EXISTS portal_settings (
  key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS oauth_identities (
  provider TEXT NOT NULL,
  provider_uid TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  login TEXT,
  linked_at INTEGER NOT NULL,
  PRIMARY KEY (provider, provider_uid)
);
CREATE INDEX IF NOT EXISTS idx_oauth_identities_user ON oauth_identities(user_id);
CREATE TABLE IF NOT EXISTS oauth_states (
  state TEXT PRIMARY KEY,
  mode TEXT NOT NULL,
  next_url TEXT NOT NULL,
  user_id INTEGER,
  expires_at INTEGER NOT NULL
);
"""

DEFAULT_APARTMENTS = [("A", 4, 4), ("B", 3, 3)]


def now() -> int:
    return int(time.time())


def h(s: str) -> str:
    return hashlib.sha256(s.encode()).hexdigest()


def hash_password(pw: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(pw.encode(), salt=salt, n=16384, r=8, p=1, dklen=32)
    return "scrypt$" + salt.hex() + "$" + dk.hex()


def verify_password(stored: str, pw: str) -> bool:
    try:
        algo, salt, dk = (stored or "").split("$")
        if algo != "scrypt":
            return False
        calc = hashlib.scrypt(pw.encode(), salt=bytes.fromhex(salt), n=16384, r=8, p=1, dklen=32)
        return hmac.compare_digest(calc.hex(), dk)
    except Exception:
        return False


def pkce_ok(verifier: str, challenge: str) -> bool:
    if not verifier or not challenge:
        return False
    digest = hashlib.sha256(verifier.encode()).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode() == challenge


# ---------------------------------------------------------------- app

class App:
    def __init__(self, db_path=":memory:", base_url="https://id.wayne-apps.online",
                 clients=None, owner=None, allowed_origins=None,
                 github=None, github_fetcher=None):
        self.db_path = db_path
        self.base_url = base_url.rstrip("/")
        env_origins = [o.strip().rstrip("/") for o in os.environ.get("ID_ALLOWED_ORIGINS", "").split(",") if o.strip()]
        self.allowed_origins = [o.rstrip("/") for o in (allowed_origins or env_origins or [
            "https://www.wayne-apps.online",
            "https://wayne-apps.online",
            "https://health.wayne-apps.online",
        ])]
        gh_id = gh_secret = None
        if isinstance(github, dict):
            gh_id = (github.get("client_id") or "").strip() or None
            gh_secret = (github.get("client_secret") or "").strip() or None
        elif isinstance(github, (tuple, list)) and len(github) == 2:
            gh_id = (github[0] or "").strip() or None
            gh_secret = (github[1] or "").strip() or None
        self.github_client_id = gh_id
        self.github_client_secret = gh_secret
        self._github_fetcher = github_fetcher
        self.db = sqlite3.connect(db_path, check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.db.executescript(SCHEMA)
        self._seed_apartments()
        self.db.execute("INSERT OR IGNORE INTO windows (id, state, quota, used) VALUES (1,'OPEN',NULL,0)")
        for c in (clients or []):
            self.upsert_client(**c)
        if owner:
            if isinstance(owner, dict):
                self.ensure_owner(owner.get("username"), owner.get("password"))
            else:
                self.ensure_owner(*owner)
        self.db.commit()

    # -- 基础
    def _seed_apartments(self):
        rows = self.db.execute("SELECT COUNT(*) c FROM apartments").fetchone()["c"]
        if rows:
            return
        for building, floors, per in DEFAULT_APARTMENTS:
            for f in range(1, floors + 1):
                for i in range(1, per + 1):
                    self.db.execute(
                        "INSERT OR IGNORE INTO apartments (building, unit, floor) VALUES (?,?,?)",
                        (building, f"{f}0{i}", f))

    def audit(self, action, user_id=None, detail=""):
        self.db.execute("INSERT INTO audit (at, user_id, action, detail) VALUES (?,?,?,?)",
                        (now(), user_id, action, detail))

    def upsert_client(self, id, redirect_uri, name=None, required_tier=2, secret=None):
        self.db.execute(
            "INSERT INTO clients (id,name,redirect_uri,required_tier,secret) VALUES (?,?,?,?,?) "
            "ON CONFLICT(id) DO UPDATE SET redirect_uri=excluded.redirect_uri, "
            "required_tier=excluded.required_tier, "
            "secret=COALESCE(excluded.secret, clients.secret)",
            (id, name or id, redirect_uri, required_tier, secret))

    def ensure_owner(self, username, password):
        row = self.db.execute("SELECT COUNT(*) c FROM users").fetchone()["c"]
        if row or not (username and password):
            return
        self.create_user(username, password, role="owner", name="管理员")

    def create_user(self, username, password=None, role="resident", name=None):
        sub = "u_" + secrets.token_hex(4)
        pw_hash = hash_password(password) if password else None
        cur = self.db.execute(
            "INSERT INTO users (sub,username,password_hash,name,role,created_at) VALUES (?,?,?,?,?,?)",
            (sub, username, pw_hash, name or username, role, now()))
        uid = cur.lastrowid
        uname = username
        self.db.execute(
            "INSERT INTO residents (user_id, resident_no, apartment_id, joined_at) VALUES (?,?,?,?)",
            (uid, self.next_resident_no(), self.assign_apartment(), now()))
        return uid, uname

    def github_enabled(self) -> bool:
        return bool(self.github_client_id and self.github_client_secret)

    def user_github(self, user_id):
        return self.db.execute(
            "SELECT provider_uid, login FROM oauth_identities WHERE provider='github' AND user_id=?",
            (user_id,)).fetchone()

    def next_resident_no(self) -> int:
        row = self.db.execute("SELECT value FROM seq WHERE name='resident'").fetchone()
        if row:
            v = row["value"] + 1
            self.db.execute("UPDATE seq SET value=? WHERE name='resident'", (v,))
        else:
            v = 1
            self.db.execute("INSERT INTO seq (name,value) VALUES ('resident',1)")
        return v

    def assign_apartment(self):
        row = self.db.execute(
            "SELECT id FROM apartments WHERE status='empty' ORDER BY building, floor, unit LIMIT 1").fetchone()
        if not row:
            return None
        self.db.execute("UPDATE apartments SET status='taken' WHERE id=?", (row["id"],))
        return row["id"]

    def window_state(self):
        return self.db.execute("SELECT * FROM windows WHERE id=1").fetchone()

    def registration_open(self):
        w = self.window_state()
        if w["state"] != "OPEN":
            return False, "当前暂未开放新账号注册"
        t = now()
        if w["opens_at"] and t < w["opens_at"]:
            return False, "注册尚未开始"
        if w["closes_at"] and t > w["closes_at"]:
            return False, "本期注册已结束"
        if w["quota"] is not None and w["used"] >= w["quota"]:
            return False, "本期注册名额已满"
        return True, ""

    # -- 会话
    def new_session(self, user_id) -> str:
        sid = secrets.token_urlsafe(32)
        self.db.execute("INSERT INTO sessions (sid_hash,user_id,expires_at,created_at) VALUES (?,?,?,?)",
                        (h(sid), user_id, now() + SESSION_TTL, now()))
        return sid

    def session_user(self, sid):
        if not sid:
            return None
        r = self.db.execute(
            "SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id "
            "WHERE s.sid_hash=? AND s.expires_at>?", (h(sid), now())).fetchone()
        return r

    def kill_session(self, sid):
        if sid:
            self.db.execute("DELETE FROM sessions WHERE sid_hash=?", (h(sid),))

    def identity(self, user) -> dict:
        res = self.db.execute("SELECT * FROM residents WHERE user_id=?", (user["id"],)).fetchone()
        apt = None
        if res and res["apartment_id"]:
            a = self.db.execute("SELECT * FROM apartments WHERE id=?", (res["apartment_id"],)).fetchone()
            if a:
                apt = {"building": a["building"], "unit": a["unit"]}
        tier = 3 if user["role"] in ("owner", "staff") else 2
        gh = self.user_github(user["id"])
        return {
            "sub": user["sub"], "preferred_username": user["username"],
            "name": user["name"] or user["username"],
            "resident_no": res["resident_no"] if res else None,
            "role": user["role"], "tier": tier, "apartment": apt,
            "github_login": gh["login"] if gh else None,
            "entitlements": [],   # 由 /api/me 按 client 计算
        }

    # ---------------------------------------------------------- HTTP
    def handle(self, method, path, query, headers, body, cookies=None):
        """返回 (status, headers list, body str)。便于直接单测，不需要 socket。"""
        q = dict(urllib.parse.parse_qsl(query))
        form = {}
        if body and (headers.get("content-type", "").startswith("application/x-www-form-urlencoded")):
            form = dict(urllib.parse.parse_qsl(body))
        ck = cookies or {}

        if method == "OPTIONS" and path == "/api/session":
            return self.session_preflight(headers, methods="GET, OPTIONS")
        if method == "OPTIONS" and path == "/api/portal/editions":
            return self.session_preflight(headers, methods="GET, POST, OPTIONS")
        if method == "GET" and path == "/api/session":
            return self.session(ck, headers)
        if method == "GET" and path == "/api/portal/editions":
            return self.portal_editions_get(headers)
        if method == "POST" and path == "/api/portal/editions":
            return self.portal_editions_post(body, ck, headers)
        if method == "GET" and path == "/authorize":
            return self.authorize_get(q, ck)
        if method == "POST" and path == "/authorize":
            return self.authorize_post({**q, **form}, ck)
        if method == "POST" and path == "/api/token":
            return self.token(form, headers)
        if method == "GET" and path == "/api/me":
            return self.me(headers)
        if method in ("GET", "POST") and path == "/logout":
            return self.logout(q, ck)
        if method == "GET" and path == "/register":
            return 200, [("Content-Type", "text/html; charset=utf-8")], self.register_page({"next": q.get("next", ""), "error": ""})
        if method == "POST" and path == "/register":
            return self.register_submit(form, ck)
        if method == "GET" and path == "/login":
            return 200, [("Content-Type", "text/html; charset=utf-8")], self.login_page({"next": q.get("next", ""), "error": ""})
        if method == "POST" and path == "/login":
            return self.login_submit(form, ck)
        if method == "GET" and path == "/auth/github":
            return self.github_start(q, ck)
        if method == "GET" and path == "/auth/github/callback":
            return self.github_callback(q, ck)
        if method == "POST" and path == "/account/github/unlink":
            return self.github_unlink(ck)
        if method == "GET" and path == "/admin":
            return self.admin(ck)
        if method == "POST" and path == "/admin/window":
            return self.admin_window(form, ck)
        if method == "POST" and path == "/admin/editions":
            return self.admin_editions(body, ck)
        if method == "GET" and path == "/api/public/stats":
            n = self.db.execute("SELECT COUNT(*) c FROM residents").fetchone()["c"]
            return 200, [("Content-Type", "application/json; charset=utf-8"),
                         ("Access-Control-Allow-Origin", "*")], json.dumps({"residents": n})
        if method == "GET" and path == "/":
            return self.home(ck)
        if method == "GET" and path == "/healthz":
            return 200, [("Content-Type", "text/html; charset=utf-8")], "<h1>id service</h1>"
        return 404, [("Content-Type", "text/plain; charset=utf-8")], "not found"

    # -- /authorize
    def _client(self, client_id):
        return self.db.execute("SELECT * FROM clients WHERE id=?", (client_id,)).fetchone()

    def authorize_get(self, q, ck):
        err = self._authorize_error(q)
        if err:
            return self._redirect_error(q, err)
        user = self.session_user(ck.get(COOKIE))
        if not user:
            return 200, [("Content-Type", "text/html; charset=utf-8")], self.auth_page(q, "")
        return self.authorize_finish(q, user)

    def authorize_post(self, q, ck):
        err = self._authorize_error(q)
        if err:
            return self._redirect_error(q, err)
        user = self.verify_login(q.get("username", ""), q.get("password", ""))
        if not user:
            return 200, [("Content-Type", "text/html; charset=utf-8")], self.auth_page(q, "用户名或密码不正确")
        return self.authorize_finish(q, user, extra=[("Set-Cookie", self.cookie(self.new_session(user["id"])))])

    def _authorize_error(self, q):
        if q.get("response_type") != "code":
            return ("invalid_request", "response_type 必须为 code", q.get("redirect_uri", ""))
        c = self._client(q.get("client_id", ""))
        if not c or c["redirect_uri"] != q.get("redirect_uri"):
            return ("invalid_request", "client_id 或 redirect_uri 不匹配", None)
        if not q.get("state"):
            return ("invalid_request", "缺少 state", c["redirect_uri"])
        if not q.get("code_challenge") or q.get("code_challenge_method", "S256") != "S256":
            return ("invalid_request", "必须使用 PKCE S256", c["redirect_uri"])
        return None

    def authorize_finish(self, q, user, extra=None):
        code = secrets.token_urlsafe(24)
        self.db.execute(
            "INSERT INTO codes (code,client_id,user_id,challenge,redirect_uri,expires_at) VALUES (?,?,?,?,?,?)",
            (code, q["client_id"], user["id"], q["code_challenge"], q["redirect_uri"], now() + CODE_TTL))
        self.db.commit()
        self.audit("authorize", user["id"], q["client_id"])
        target = q["redirect_uri"] + "?" + urllib.parse.urlencode({"code": code, "state": q["state"]})
        return 302, [("Location", target)] + (extra or []), ""

    def _redirect_error(self, q, err):
        kind, msg, uri = err
        if not uri:
            return 400, [("Content-Type", "text/html; charset=utf-8")], self.simple("授权失败", msg)
        target = uri + "?" + urllib.parse.urlencode(
            {"error": kind, "error_description": msg, "state": q.get("state", "")})
        return 302, [("Location", target)], ""

    # -- /api/token
    def token(self, form, headers):
        client_id, secret = self._client_credentials(form, headers)
        c = self._client(client_id or "")
        if not c or (c["secret"] and c["secret"] != secret):
            return self.json(401, {"error": "invalid_client"})
        if form.get("grant_type") != "authorization_code":
            return self.json(400, {"error": "unsupported_grant_type"})
        row = self.db.execute("SELECT * FROM codes WHERE code=?", (form.get("code"),)).fetchone()
        if not row or row["used_at"] or row["expires_at"] < now():
            return self.json(400, {"error": "invalid_grant"})
        if row["client_id"] != client_id or row["redirect_uri"] != form.get("redirect_uri"):
            return self.json(400, {"error": "invalid_grant"})
        if not pkce_ok(form.get("code_verifier", ""), row["challenge"]):
            return self.json(400, {"error": "invalid_grant"})
        self.db.execute("UPDATE codes SET used_at=? WHERE code=?", (now(), row["code"]))
        at = secrets.token_urlsafe(32)
        self.db.execute("INSERT INTO tokens (token_hash,user_id,client_id,expires_at) VALUES (?,?,?,?)",
                        (h(at), row["user_id"], client_id, now() + TOKEN_TTL))
        self.db.commit()
        return self.json(200, {"access_token": at, "token_type": "Bearer", "expires_in": TOKEN_TTL})

    def _client_credentials(self, form, headers):
        auth = headers.get("authorization", "")
        if auth.lower().startswith("basic "):
            try:
                raw = base64.b64decode(auth.split(None, 1)[1]).decode()
                cid, _, sec = raw.partition(":")
                return urllib.parse.unquote(cid), urllib.parse.unquote(sec)
            except Exception:
                return None, None
        return form.get("client_id"), form.get("client_secret")

    # -- /api/me
    def me(self, headers):
        auth = headers.get("authorization", "")
        parts = auth.split(None, 1)
        if len(parts) < 2 or parts[0].lower() != "bearer" or not parts[1].strip():
            return self.json(401, {"error": "invalid_token"})
        th = h(parts[1].strip())
        row = self.db.execute(
            "SELECT t.*, u.* FROM tokens t JOIN users u ON u.id=t.user_id "
            "WHERE t.token_hash=? AND t.expires_at>? AND t.revoked_at IS NULL",
            (th, now())).fetchone()
        if not row:
            return self.json(401, {"error": "invalid_token"})
        user = self.db.execute("SELECT * FROM users WHERE id=?", (row["user_id"],)).fetchone()
        ident = self.identity(user)
        c = self._client(row["client_id"])
        if c and ident["tier"] < c["required_tier"]:
            ident["entitlements"] = []
        else:
            ident["entitlements"] = [f'{c["id"]}:read', f'{c["id"]}:write'] if c else []
        ident["exp"] = row["expires_at"]
        ident["client_id"] = row["client_id"]
        return self.json(200, ident)

    # -- 门户 / 子应用直接读取登录态（Cookie 会话，带 CORS）
    def _cors(self, headers):
        origin = (headers.get("origin") or "").rstrip("/")
        if origin and origin in self.allowed_origins:
            return [("Access-Control-Allow-Origin", origin),
                    ("Access-Control-Allow-Credentials", "true"),
                    ("Vary", "Origin")]
        return []

    def session_preflight(self, headers, methods="GET, OPTIONS"):
        origin = (headers.get("origin") or "").rstrip("/")
        if origin and origin in self.allowed_origins:
            return 204, [("Access-Control-Allow-Origin", origin),
                         ("Access-Control-Allow-Credentials", "true"),
                         ("Access-Control-Allow-Methods", methods),
                         ("Access-Control-Allow-Headers", "Content-Type"),
                         ("Access-Control-Max-Age", "600"),
                         ("Vary", "Origin")], ""
        return 204, [], ""

    def session(self, ck, headers):
        user = self.session_user(ck.get(COOKIE))
        base = [("Content-Type", "application/json; charset=utf-8"),
                ("Cache-Control", "no-store")] + self._cors(headers)
        if not user:
            return 401, base, json.dumps({"error": "not_authenticated"})
        ident = self.identity(user)
        ident["authenticated"] = True
        return 200, base, json.dumps(ident, ensure_ascii=False)

    def portal_default_edition(self) -> str:
        row = self.db.execute("SELECT value FROM portal_settings WHERE key='default_edition'").fetchone()
        if row and row["value"] in PORTAL_EDITION_IDS:
            return row["value"]
        return DEFAULT_PORTAL_EDITION

    def portal_editions_get(self, headers):
        base = [("Content-Type", "application/json; charset=utf-8"),
                ("Cache-Control", "no-store")] + self._cors(headers)
        row = self.db.execute("SELECT value FROM portal_settings WHERE key='visible_editions'").fetchone()
        editions = json.loads(row["value"]) if row else None
        def_row = self.db.execute("SELECT value FROM portal_settings WHERE key='default_edition'").fetchone()
        default_ed = def_row["value"] if def_row else None
        if editions and default_ed and default_ed not in editions:
            default_ed = editions[0]
        return 200, base, json.dumps({"visible_editions": editions, "default_edition": default_ed}, ensure_ascii=False)

    def portal_editions_post(self, body, ck, headers):
        base = [("Content-Type", "application/json; charset=utf-8"),
                ("Cache-Control", "no-store")] + self._cors(headers)
        me = self.session_user(ck.get(COOKIE))
        if not me:
            return 401, base, json.dumps({"error": "not_authenticated"})
        if me["role"] != "owner":
            return 403, base, json.dumps({"error": "forbidden"})
        try:
            payload = json.loads(body or "{}")
            editions = payload.get("visible_editions")
            if not isinstance(editions, list) or not editions or not all(isinstance(x, str) and x.strip() for x in editions):
                return 400, base, json.dumps({"error": "invalid_editions"})
            cleaned = [x.strip() for x in editions]
            req_default = payload.get("default_edition")
            if isinstance(req_default, str) and req_default.strip() in cleaned:
                default_ed = req_default.strip()
            else:
                prev_row = self.db.execute("SELECT value FROM portal_settings WHERE key='default_edition'").fetchone()
                default_ed = prev_row["value"] if (prev_row and prev_row["value"] in cleaned) else cleaned[0]
        except Exception:
            return 400, base, json.dumps({"error": "invalid_json"})
        ts = now()
        self.db.execute(
            "INSERT INTO portal_settings (key, value, updated_at) VALUES ('visible_editions', ?, ?) "
            "ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at",
            (json.dumps(cleaned, ensure_ascii=False), ts),
        )
        self.db.execute(
            "INSERT INTO portal_settings (key, value, updated_at) VALUES ('default_edition', ?, ?) "
            "ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at",
            (default_ed, ts),
        )
        self.db.commit()
        self.audit("portal_editions", me["id"], f"{','.join(cleaned)}|default={default_ed}")
        self.db.commit()
        return 200, base, json.dumps({"ok": True, "visible_editions": cleaned, "default_edition": default_ed}, ensure_ascii=False)

    def _safe_next(self, target):
        target = (target or "").strip()
        if target.startswith("/") and not target.startswith("//"):
            return target
        for origin in self.allowed_origins + [self.base_url]:
            if target == origin or target.startswith(origin + "/"):
                return target
        return "/"

    def home(self, ck):
        user = self.session_user(ck.get(COOKIE))
        if not user:
            return 302, [("Location", "/login")], ""
        ident = self.identity(user)
        role_label = "管理员" if ident.get("role") == "owner" else "成员"
        logout_url = "/logout?" + urllib.parse.urlencode({"post_logout_redirect_uri": PORTAL_URL})
        admin_btn = '<a class="btn" href="/admin">管理后台</a>' if ident.get("role") == "owner" else ""
        gh_login = ident.get("github_login")
        gh_row = ""
        gh_action = ""
        if gh_login or self.github_enabled():
            gh_val = f'<span class="mono">@{html.escape(gh_login)}</span>' if gh_login else "未绑定"
            gh_row = f'<div class="meta-row"><span>GitHub</span><span>{gh_val}</span></div>'
        if self.github_enabled() and not gh_login:
            gh_action = '<a class="btn" href="/auth/github?mode=link">绑定 GitHub</a>'
        elif gh_login and user["password_hash"]:
            gh_action = '<form method="post" action="/account/github/unlink" class="inline-form"><button type="submit" class="btn ghost">解绑 GitHub</button></form>'
        body = f"""<h1>Wayne ID</h1>
<p class="lead">当前已登录为 <strong class="ink">{html.escape(str(ident.get("preferred_username") or ""))}</strong>。</p>
<div class="meta-box">
  <div class="meta-row"><span>角色</span><span>{role_label}</span></div>
  <div class="meta-row"><span>权限等级</span><span class="mono">tier {ident.get("tier")}</span></div>
  {gh_row}
  <div class="meta-row"><span>通行范围</span><span>门户 · 发票盒 · 日课</span></div>
</div>
<p class="sub">所有已接入的子应用均使用此账号统一认证，无需重复注册。</p>
<div class="actions">
  <a class="btn primary" href="{PORTAL_URL}">返回门户</a>
  {gh_action}
  {admin_btn}
  <a class="btn ghost" href="{html.escape(logout_url, quote=True)}">退出登录</a>
</div>"""
        return 200, [("Content-Type", "text/html; charset=utf-8")], self.page("Wayne ID · 账号", body)

    # -- GitHub OAuth 登录与绑定
    def _oauth_state_cookie(self, value, clear=False):
        secure = "; Secure" if self.base_url.startswith("https") else ""
        if clear:
            return f"{OAUTH_STATE_COOKIE}=; Path=/auth/github; HttpOnly; SameSite=Lax; Max-Age=0{secure}"
        return f"{OAUTH_STATE_COOKIE}={value}; Path=/auth/github; HttpOnly; SameSite=Lax; Max-Age={OAUTH_STATE_TTL}{secure}"

    def _github_callback_url(self) -> str:
        return f"{self.base_url}/auth/github/callback"

    def _github_fetch_user(self, code: str, redirect_uri: str) -> dict:
        token_data = urllib.parse.urlencode({
            "client_id": self.github_client_id,
            "client_secret": self.github_client_secret,
            "code": code,
            "redirect_uri": redirect_uri,
        }).encode("utf-8")
        token_req = urllib.request.Request(
            "https://github.com/login/oauth/access_token",
            data=token_data,
            headers={
                "Accept": "application/json",
                "Content-Type": "application/x-www-form-urlencoded",
                "User-Agent": "Wayne-ID",
            },
            method="POST",
        )
        with urllib.request.urlopen(token_req, timeout=10) as resp:
            tok = json.loads(resp.read().decode("utf-8"))
        access_token = tok.get("access_token")
        if not access_token:
            raise ValueError(tok.get("error_description") or tok.get("error") or "missing access_token")
        user_req = urllib.request.Request(
            "https://api.github.com/user",
            headers={
                "Authorization": f"Bearer {access_token}",
                "Accept": "application/vnd.github+json",
                "User-Agent": "Wayne-ID",
            },
            method="GET",
        )
        with urllib.request.urlopen(user_req, timeout=10) as resp:
            info = json.loads(resp.read().decode("utf-8"))
        if not info.get("id") or not info.get("login"):
            raise ValueError("invalid github user profile")
        return {
            "id": str(info["id"]),
            "login": str(info["login"]),
            "name": str(info.get("name") or info["login"]),
        }

    def _unique_github_username(self, raw_login: str, gh_uid: str) -> str:
        cleaned = re.sub(r"[^\w.-]", "", (raw_login or "").strip())[:24]
        base = cleaned if len(cleaned) >= 2 else f"gh_{gh_uid}"[:24]
        candidates = [base, f"{base[:24]}_gh"] + [f"{base[:22]}_gh{i}" for i in range(2, 50)]
        for cand in candidates:
            if not self.db.execute("SELECT 1 FROM users WHERE username=?", (cand,)).fetchone():
                return cand
        return f"gh_{secrets.token_hex(4)}"

    def github_start(self, q, ck):
        if not self.github_enabled():
            return 404, [("Content-Type", "text/html; charset=utf-8")], self.simple("未启用 GitHub 登录", "管理员尚未配置 GitHub OAuth 应用。")
        self.db.execute("DELETE FROM oauth_states WHERE expires_at<=?", (now(),))
        mode = "link" if q.get("mode") == "link" else "login"
        user_id = None
        if mode == "link":
            me = self.session_user(ck.get(COOKIE))
            if not me:
                return 302, [("Location", "/login?next=/")], ""
            user_id = me["id"]
            next_url = self._safe_next(q.get("next") or "/")
        else:
            next_url = self._safe_next(q.get("next") or "/")
        state = secrets.token_urlsafe(24)
        self.db.execute(
            "INSERT INTO oauth_states (state, mode, next_url, user_id, expires_at) VALUES (?,?,?,?,?)",
            (state, mode, next_url, user_id, now() + OAUTH_STATE_TTL),
        )
        self.db.commit()
        params = urllib.parse.urlencode({
            "client_id": self.github_client_id,
            "redirect_uri": self._github_callback_url(),
            "scope": "read:user",
            "state": state,
        })
        return 302, [
            ("Location", f"https://github.com/login/oauth/authorize?{params}"),
            ("Set-Cookie", self._oauth_state_cookie(state)),
        ], ""

    def github_callback(self, q, ck):
        clear_hdr = ("Set-Cookie", self._oauth_state_cookie("", clear=True))
        if not self.github_enabled():
            return 404, [("Content-Type", "text/html; charset=utf-8"), clear_hdr], self.simple("未启用 GitHub 登录", "管理员尚未配置 GitHub OAuth 应用。")
        if q.get("error"):
            return 400, [("Content-Type", "text/html; charset=utf-8"), clear_hdr], self.simple("GitHub 授权未完成", "已取消或拒绝 GitHub 授权，可随时重新尝试。")
        state = (q.get("state") or "").strip()
        code = (q.get("code") or "").strip()
        ck_state = (ck.get(OAUTH_STATE_COOKIE) or "").strip()
        row = self.db.execute("SELECT * FROM oauth_states WHERE state=?", (state,)).fetchone() if state else None
        if row:
            self.db.execute("DELETE FROM oauth_states WHERE state=?", (state,))
            self.db.commit()
        if not code or not state or not ck_state or not hmac.compare_digest(state, ck_state) or not row or row["expires_at"] <= now():
            return 400, [("Content-Type", "text/html; charset=utf-8"), clear_hdr], self.simple("登录状态已失效", "GitHub 授权校验失败或已过期，请返回重试。")

        fetcher = self._github_fetcher or self._github_fetch_user
        try:
            gh = fetcher(code, self._github_callback_url())
            gh_uid = str(gh["id"]).strip()
            gh_login = str(gh["login"]).strip()
            gh_name = str(gh.get("name") or gh_login).strip()
            if not gh_uid or not gh_login:
                raise ValueError("empty github identity")
        except Exception:
            return 502, [("Content-Type", "text/html; charset=utf-8"), clear_hdr], self.simple("GitHub 验证失败", "与 GitHub 交换身份信息时出错，请稍后再试。")

        if row["mode"] == "link":
            me = self.session_user(ck.get(COOKIE))
            if not me or me["id"] != row["user_id"]:
                return 403, [("Content-Type", "text/html; charset=utf-8"), clear_hdr], self.simple("绑定会话已失效", "请重新登录后再到账号中心绑定 GitHub。")
            existing = self.db.execute(
                "SELECT user_id FROM oauth_identities WHERE provider='github' AND provider_uid=?",
                (gh_uid,),
            ).fetchone()
            if existing and existing["user_id"] != me["id"]:
                return 409, [("Content-Type", "text/html; charset=utf-8"), clear_hdr], self.simple("无法绑定 GitHub", "该 GitHub 账号已绑定到其他 Wayne ID。")
            self.db.execute("DELETE FROM oauth_identities WHERE provider='github' AND user_id=?", (me["id"],))
            self.db.execute(
                "INSERT INTO oauth_identities (provider, provider_uid, user_id, login, linked_at) VALUES ('github',?,?,?,?)",
                (gh_uid, me["id"], gh_login, now()),
            )
            self.audit("github_link", me["id"], gh_login)
            self.db.commit()
            return 302, [("Location", row["next_url"] or "/"), clear_hdr], ""

        # mode == "login"
        linked = self.db.execute(
            "SELECT user_id FROM oauth_identities WHERE provider='github' AND provider_uid=?",
            (gh_uid,),
        ).fetchone()
        if linked:
            uid = linked["user_id"]
            self.db.execute(
                "UPDATE oauth_identities SET login=? WHERE provider='github' AND provider_uid=?",
                (gh_login, gh_uid),
            )
            sid = self.new_session(uid)
            self.audit("login", uid, f"github:{gh_login}")
            self.db.commit()
            return 302, [("Location", row["next_url"] or "/"), clear_hdr, ("Set-Cookie", self.cookie(sid))], ""

        ok, why = self.registration_open()
        if not ok:
            return 409, [("Content-Type", "text/html; charset=utf-8"), clear_hdr], self.simple(
                "暂未开放新用户注册",
                f"{why}。若你已有 Wayne ID，请先使用账号密码登录后在账号中心绑定 GitHub。",
            )
        username = self._unique_github_username(gh_login, gh_uid)
        uid, _ = self.create_user(username, password=None, role="resident", name=gh_name)
        self.db.execute("UPDATE windows SET used=used+1 WHERE id=1")
        self.db.execute(
            "INSERT INTO oauth_identities (provider, provider_uid, user_id, login, linked_at) VALUES ('github',?,?,?,?)",
            (gh_uid, uid, gh_login, now()),
        )
        sid = self.new_session(uid)
        self.audit("register_github", uid, gh_login)
        self.db.commit()
        return 302, [("Location", row["next_url"] or "/"), clear_hdr, ("Set-Cookie", self.cookie(sid))], ""

    def github_unlink(self, ck):
        me = self.session_user(ck.get(COOKIE))
        if not me:
            return 302, [("Location", "/login?next=/")], ""
        if not me["password_hash"]:
            return 400, [("Content-Type", "text/html; charset=utf-8")], self.simple(
                "无法解绑 GitHub",
                "当前账号仅通过 GitHub 登录，尚未设置本地密码，为避免无法登录暂不支持直接解绑。",
            )
        self.db.execute("DELETE FROM oauth_identities WHERE provider='github' AND user_id=?", (me["id"],))
        self.audit("github_unlink", me["id"], "")
        self.db.commit()
        return 302, [("Location", "/")], ""

    # -- /logout
    def logout(self, q, ck):
        self.kill_session(ck.get(COOKIE))
        self.db.commit()
        target = self._safe_next(q.get("post_logout_redirect_uri") or "/")
        return 302, [("Location", target), ("Set-Cookie", self.cookie("", clear=True))], ""

    # -- 注册 / 登录
    def login_submit(self, form, ck):
        user = self.verify_login(form.get("username", ""), form.get("password", ""))
        target = self._safe_next(form.get("next", ""))
        if not user:
            return 200, [("Content-Type", "text/html; charset=utf-8")], self.login_page({"next": target, "error": "用户名或密码不正确"})
        sid = self.new_session(user["id"])
        self.db.commit()
        self.audit("login", user["id"], "local")
        self.db.commit()
        return 302, [("Location", target), ("Set-Cookie", self.cookie(sid))], ""

    def verify_login(self, username, password):
        u = self.db.execute("SELECT * FROM users WHERE username=?", ((username or "").strip(),)).fetchone()
        if u and u["password_hash"] and verify_password(u["password_hash"], password or ""):
            return u
        return None

    def register_submit(self, form, ck):
        target = self._safe_next(form.get("next", ""))
        ok, why = self.registration_open()
        if not ok:
            return 409, [("Content-Type", "text/html; charset=utf-8")], self.simple("暂未开放注册", why)
        username = (form.get("username") or "").strip()
        password = form.get("password") or ""
        if not re.fullmatch(r"[\w\u4e00-\u9fa5.-]{2,30}", username):
            return 400, [("Content-Type", "text/html; charset=utf-8")], self.register_page({"next": target, "error": "用户名 2–30 字，仅支持字母、数字、中文及 . _ -"})
        if len(password) < 8:
            return 400, [("Content-Type", "text/html; charset=utf-8")], self.register_page({"next": target, "error": "密码至少 8 位"})
        if self.db.execute("SELECT 1 FROM users WHERE username=?", (username,)).fetchone():
            return 409, [("Content-Type", "text/html; charset=utf-8")], self.register_page({"next": target, "error": "该用户名已被注册"})
        uid, _ = self.create_user(username, password)
        self.db.execute("UPDATE windows SET used=used+1 WHERE id=1")
        self.db.commit()
        self.audit("register", uid, username)
        sid = self.new_session(uid)
        self.db.commit()
        return 302, [("Location", target), ("Set-Cookie", self.cookie(sid))], ""

    # -- 管理页
    def admin(self, ck):
        me = self.session_user(ck.get(COOKIE))
        if not me:
            return 302, [("Location", "/login?next=/admin")], ""
        if me["role"] != "owner":
            return 403, [("Content-Type", "text/html; charset=utf-8")], self.simple("无权访问", "这里只有管理员可以访问")
        rs = self.db.execute(
            "SELECT r.resident_no, u.username, u.role, r.joined_at "
            "FROM residents r JOIN users u ON u.id=r.user_id "
            "ORDER BY r.resident_no").fetchall()
        w = self.window_state()
        rows = "".join(
            f"<tr><td class='mono'>{r['resident_no']:03d}</td><td>{html.escape(r['username'])}</td>"
            f"<td class='mono'>{html.escape(r['role'])}</td></tr>"
            for r in rs)
        state_labels = [("OPEN", "开放注册"), ("CLOSED", "暂停注册"), ("MAINTENANCE", "维护中")]
        options = "".join(
            f'<option value="{s}"{" selected" if s==w["state"] else ""}>{label}（{s}）</option>'
            for s, label in state_labels)
        vis_row = self.db.execute("SELECT value FROM portal_settings WHERE key='visible_editions'").fetchone()
        saved_visible = set(json.loads(vis_row["value"])) if vis_row else set(PORTAL_EDITION_IDS)
        default_ed = self.portal_default_edition()
        ed_checks = "".join(
            f'<label class="check-pill"><input type="checkbox" name="visible_editions" value="{eid}"'
            f'{" checked" if eid in saved_visible else ""}><span>{html.escape(label)}</span></label>'
            for eid, label in PORTAL_EDITIONS
        )
        ed_options = "".join(
            f'<option value="{eid}"{" selected" if eid == default_ed else ""}>{html.escape(label)}</option>'
            for eid, label in PORTAL_EDITIONS
        )
        body = f"""<h1>管理后台</h1>
<p class="lead">账号 <strong class="ink mono">{len(rs)}</strong> 个 · 注册状态 <strong class="ink mono">{w['state']}</strong> · 已用名额 <strong class="ink mono">{w['used']}</strong></p>
<form method="post" action="/admin/window" class="admin-form">
  <div class="field"><label for="state">注册开关</label><select id="state" name="state">{options}</select></div>
  <div class="field"><label for="quota">名额上限</label><input id="quota" name="quota" placeholder="留空表示不限" value="{w['quota'] if w['quota'] is not None else ''}"></div>
  <button type="submit" class="btn primary">保存设置</button>
</form>
<section class="admin-section">
  <h2 class="admin-section-title">门户展陈设置</h2>
  <form method="post" action="/admin/editions" class="admin-editions-form">
    <div class="editions-checks" role="group" aria-label="访客可见主题">{ed_checks}</div>
    <div class="admin-editions-row">
      <div class="field"><label for="default_edition">默认主题</label><select id="default_edition" name="default_edition">{ed_options}</select></div>
      <button type="submit" class="btn primary">保存门户主题</button>
    </div>
  </form>
</section>
<table><thead><tr><th>编号</th><th>用户名</th><th>角色</th></tr></thead>
<tbody>{rows}</tbody></table>
<div class="footer-links"><a href="/">← 返回账号</a><a href="{PORTAL_URL}">返回门户</a></div>"""
        return 200, [("Content-Type", "text/html; charset=utf-8")], self.page("管理后台 · Wayne ID", body, wide=True, brand_suffix="admin")

    def admin_editions(self, body, ck):
        me = self.session_user(ck.get(COOKIE))
        if not me or me["role"] != "owner":
            return 403, [("Content-Type", "text/html; charset=utf-8")], self.simple("无权访问", "只有管理员可以修改")
        qs = urllib.parse.parse_qs(body or "")
        picked = {x.strip() for x in qs.get("visible_editions", []) if x.strip() in PORTAL_EDITION_IDS}
        req_default = (qs.get("default_edition") or [""])[0].strip()
        if req_default in PORTAL_EDITION_IDS:
            default_ed = req_default
        elif picked:
            default_ed = next(eid for eid, _ in PORTAL_EDITIONS if eid in picked)
        else:
            default_ed = DEFAULT_PORTAL_EDITION
        picked.add(default_ed)
        cleaned = [eid for eid, _ in PORTAL_EDITIONS if eid in picked]
        ts = now()
        self.db.execute(
            "INSERT INTO portal_settings (key, value, updated_at) VALUES ('visible_editions', ?, ?) "
            "ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at",
            (json.dumps(cleaned, ensure_ascii=False), ts),
        )
        self.db.execute(
            "INSERT INTO portal_settings (key, value, updated_at) VALUES ('default_edition', ?, ?) "
            "ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at",
            (default_ed, ts),
        )
        self.db.commit()
        self.audit("portal_editions", me["id"], f"{','.join(cleaned)}|default={default_ed}")
        self.db.commit()
        return 302, [("Location", "/admin")], ""

    def admin_window(self, form, ck):
        me = self.session_user(ck.get(COOKIE))
        if not me or me["role"] != "owner":
            return 403, [("Content-Type", "text/html; charset=utf-8")], self.simple("无权访问", "只有管理员可以修改")
        state = form.get("state") if form.get("state") in ("OPEN", "CLOSED", "MAINTENANCE") else "OPEN"
        quota = form.get("quota", "").strip()
        self.db.execute("UPDATE windows SET state=?, quota=?, used=0 WHERE id=1",
                        (state, int(quota) if quota.isdigit() else None))
        self.db.commit()
        self.audit("window", me["id"], state)
        return 302, [("Location", "/admin")], ""

    # ---------------------------------------------------------- 输出
    def json(self, status, obj):
        return status, [("Content-Type", "application/json; charset=utf-8")], json.dumps(obj, ensure_ascii=False)

    def cookie(self, value, clear=False):
        secure = "; Secure" if self.base_url.startswith("https") else ""
        if clear:
            return f"{COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0{secure}"
        return f"{COOKIE}={value}; Path=/; HttpOnly; SameSite=Lax; Max-Age={SESSION_TTL}{secure}"

    def page(self, title, body, wide=False, brand_suffix="id"):
        max_w = "640px" if wide else "440px"
        fallback_ed = self.portal_default_edition()
        fallback_color = PORTAL_THEME_COLORS.get(fallback_ed, "#F6F2E9")
        return f"""<!DOCTYPE html><html lang="zh-CN" data-edition="{fallback_ed}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" id="meta-theme-color" content="{fallback_color}">
<title>{html.escape(title)}</title>
<script>
(function(){{
  try{{
    var p=new URLSearchParams(location.search);
    var q=p.get("edition");
    var s=localStorage.getItem("wayne_id_edition");
    var ed=q||s||"{fallback_ed}";
    var colors={{"cyanotype-archive":"#0E3A6E","woodblock-atelier":"#F4F8FB","kinetic-obsidian":"#090a0d","cassette-riso":"#F6F2E9"}};
    if(!colors[ed]) ed="{fallback_ed}";
    if(q&&colors[q]) localStorage.setItem("wayne_id_edition",q);
    document.documentElement.setAttribute("data-edition",ed);
    var m=document.getElementById("meta-theme-color");
    if(m) m.setAttribute("content",colors[ed]);
  }}catch(e){{}}
}})();
</script>
<style>
:root,[data-edition="cyanotype-archive"]{{
  color-scheme:light;
  --bg:#0e3a6e;--bg-pattern:linear-gradient(rgba(248,246,240,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(248,246,240,.06) 1px,transparent 1px);
  --bg-size:36px 36px;
  --card:rgba(253,252,248,.97);--surface-el:#f2efe6;--input-bg:#ffffff;--meta-bg:#f4f1e8;
  --border:rgba(14,58,110,.15);--border-strong:rgba(14,58,110,.34);
  --ink:#102a4c;--ink-2:#395374;--ink-3:#667c98;
  --btn-bg:#0e3a6e;--btn-ink:#fdfcf8;--btn-hover:#0a2b52;--btn-sec-hover:#e8e4d8;
  --dot:#1e56a0;--err:#b91c1c;--err-bg:rgba(185,28,28,.08);--err-bd:rgba(185,28,28,.24);
  --shadow:0 24px 60px -18px rgba(5,20,42,.48),0 4px 16px -4px rgba(5,20,42,.18);
  --paper-grain:0.032;
  --serif:"Iowan Old Style","Baskerville","Songti SC","Noto Serif SC",Georgia,serif;
  --sans:-apple-system,BlinkMacSystemFont,"SF Pro Text","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;
  --mono:"SF Mono","JetBrains Mono",ui-monospace,Menlo,Monaco,Consolas,monospace;
  --head-font:var(--serif);
  --ease:cubic-bezier(.23,1,.32,1);
}}
[data-edition="woodblock-atelier"]{{
  color-scheme:light;
  --bg:#edf4f9;
  --bg-pattern:radial-gradient(circle at 82% 16%,rgba(200,66,49,.14) 0%,rgba(200,66,49,0) 22%),linear-gradient(to bottom,#f4f8fb 0%,#dfedf7 68%,#12396b 100%);
  --bg-size:100% 100%;
  --card:rgba(255,255,255,.96);--surface-el:#f4f8fb;--input-bg:#ffffff;--meta-bg:#f5f8fb;
  --border:rgba(22,44,70,.12);--border-strong:rgba(22,44,70,.28);
  --ink:#142840;--ink-2:#41556b;--ink-3:#6c7f94;
  --btn-bg:#12396b;--btn-ink:#ffffff;--btn-hover:#0c284d;--btn-sec-hover:#e8f0f6;
  --dot:#c84231;--err:#b91c1c;--err-bg:rgba(200,66,49,.08);--err-bd:rgba(200,66,49,.26);
  --shadow:0 24px 60px -18px rgba(14,30,50,.22),0 4px 16px -4px rgba(14,30,50,.08);
  --paper-grain:0.03;
  --head-font:var(--serif);
}}
[data-edition="kinetic-obsidian"]{{
  color-scheme:dark;
  --bg:#090a0d;
  --bg-pattern:radial-gradient(rgba(154,162,177,.14) 1px,transparent 1px);
  --bg-size:30px 30px;
  --card:rgba(16,18,23,.94);--surface-el:#161921;--input-bg:#090a0d;--meta-bg:rgba(9,10,13,.65);
  --border:rgba(255,255,255,.09);--border-strong:rgba(255,255,255,.22);
  --ink:#eef0f4;--ink-2:#9aa2b1;--ink-3:#707889;
  --btn-bg:#eef0f4;--btn-ink:#090a0d;--btn-hover:#ffffff;--btn-sec-hover:#1f2430;
  --dot:#34d399;--err:#f5a39a;--err-bg:rgba(224,90,77,.12);--err-bd:rgba(224,90,77,.28);
  --shadow:0 28px 70px -18px rgba(0,0,0,.72);
  --paper-grain:0;
  --head-font:var(--sans);
}}
[data-edition="cassette-riso"]{{
  color-scheme:light;
  --bg:#f6f2e9;
  --bg-pattern:radial-gradient(rgba(27,59,72,.14) 1px,transparent 1px);
  --bg-size:24px 24px;
  --card:#fbf8f1;--surface-el:#eee8da;--input-bg:#ffffff;--meta-bg:#f6f2e9;
  --border:rgba(27,59,72,.28);--border-strong:#1b3b48;
  --ink:#1b3b48;--ink-2:#3f5c68;--ink-3:#68808a;
  --btn-bg:#f0544f;--btn-ink:#fbf8f1;--btn-hover:#d9443f;--btn-sec-hover:#e5decb;
  --dot:#f0544f;--err:#b91c1c;--err-bg:rgba(240,84,79,.1);--err-bd:rgba(240,84,79,.36);
  --shadow:6px 6px 0 rgba(27,59,72,.9);
  --paper-grain:0.036;
  --head-font:var(--sans);
}}
*,*::before,*::after{{box-sizing:border-box}}
html{{background:var(--bg)}}
body{{
  margin:0;min-height:100vh;padding:28px 18px;
  display:flex;align-items:center;justify-content:center;
  background-color:var(--bg);
  background-image:var(--bg-pattern);
  background-size:var(--bg-size);
  color:var(--ink);font:14.5px/1.65 var(--sans);-webkit-font-smoothing:antialiased;
  transition:background-color 220ms var(--ease),color 220ms var(--ease);
}}
body::after{{
  content:"";position:fixed;inset:0;pointer-events:none;z-index:1;
  opacity:var(--paper-grain);
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23n)' opacity='1'/%3E%3C/svg%3E");
}}
::selection{{background:rgba(14,58,110,.18)}}
:focus-visible{{outline:2px solid var(--btn-bg);outline-offset:2px}}
.wrap{{
  position:relative;z-index:2;
  width:100%;max-width:{max_w};
  background:var(--card);border:1px solid var(--border);
  border-radius:16px;padding:30px 28px;
  box-shadow:var(--shadow);
  transition:background-color 220ms var(--ease),border-color 220ms var(--ease);
}}
.top-row{{
  display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:20px;
}}
.brand{{
  display:inline-flex;align-items:center;gap:8px;margin-bottom:0;
  font:12px/1 var(--mono);color:var(--ink-3);letter-spacing:-.01em;
}}
.theme-dots{{display:inline-flex;align-items:center;gap:6px}}
.theme-dot{{
  width:14px;height:14px;border-radius:50%;padding:0;border:1.5px solid var(--border-strong);
  cursor:pointer;transition:transform 140ms var(--ease),box-shadow 140ms var(--ease);
}}
.theme-dot:hover{{transform:scale(1.15)}}
.theme-dot.is-active{{box-shadow:0 0 0 2px var(--card),0 0 0 3.5px var(--btn-bg)}}
.dot{{width:8px;height:8px;border-radius:50%;background:var(--dot);flex-shrink:0}}
h1{{font-family:var(--head-font);font-size:25px;font-weight:650;letter-spacing:-.02em;margin:0 0 8px;line-height:1.2}}
.lead{{margin:0 0 20px;font-size:14px;color:var(--ink-2);line-height:1.6}}
.sub{{margin:0 0 20px;font-size:13.5px;color:var(--ink-3);line-height:1.6}}
.ink{{color:var(--ink);font-weight:600}}
.mono{{font-family:var(--mono);font-variant-numeric:tabular-nums}}
label{{display:block;font-size:12.5px;color:var(--ink-2);margin:14px 0 6px;font-weight:500}}
input,select{{
  width:100%;height:40px;padding:0 12px;
  border:1px solid var(--border);border-radius:8px;
  background:var(--input-bg);color:var(--ink);font:14px var(--sans);
  transition:border-color 150ms var(--ease),background-color 150ms var(--ease);
}}
input:focus,select:focus{{border-color:var(--border-strong);outline:none}}
.err{{
  margin:14px 0 0;padding:9px 12px;border-radius:8px;
  background:var(--err-bg);border:1px solid var(--err-bd);
  color:var(--err);font-size:13px;
}}
.btn{{
  display:inline-flex;align-items:center;justify-content:center;gap:6px;
  height:38px;padding:0 15px;border-radius:8px;
  border:1px solid var(--border);background:var(--surface-el);
  color:var(--ink);font:500 13.5px var(--sans);text-decoration:none;cursor:pointer;
  transition:transform 140ms var(--ease),border-color 150ms var(--ease),background-color 150ms var(--ease);
}}
.btn:active{{transform:scale(.97)}}
.btn.primary{{
  background:var(--btn-bg);color:var(--btn-ink);border-color:var(--btn-bg);font-weight:600;
}}
.btn.full{{width:100%;margin-top:20px;height:40px}}
.btn.github{{width:100%;height:40px;margin-top:0}}
.btn.ghost{{background:transparent;color:var(--ink-2)}}
.inline-form{{display:inline-flex;margin:0}}
.divider{{display:flex;align-items:center;gap:10px;margin:16px 0 14px;font-size:12px;color:var(--ink-3)}}
.divider::before,.divider::after{{content:"";flex:1;height:1px;background:var(--border)}}
.actions{{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}}
.meta-box{{
  display:grid;gap:10px;padding:14px 16px;margin:0 0 18px;
  border:1px solid var(--border);border-radius:10px;background:var(--meta-bg);
}}
.meta-row{{display:flex;justify-content:space-between;align-items:baseline;gap:16px;font-size:13.5px}}
.meta-row span:first-child{{color:var(--ink-3);font-size:12.5px}}
.footer-links{{
  display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;
  margin-top:22px;padding-top:16px;border-top:1px solid var(--border);
  font-size:13px;color:var(--ink-3);
}}
.footer-links a{{color:var(--ink-2);text-decoration:none;transition:color 150ms var(--ease)}}
.admin-form{{display:grid;grid-template-columns:1fr 1fr auto;gap:10px;align-items:end;margin:0 0 22px}}
.admin-form .field label{{margin-top:0}}
.admin-form .btn{{height:40px;white-space:nowrap}}
.admin-section{{margin:0 0 22px;padding:14px 16px;border:1px solid var(--border);border-radius:10px;background:var(--meta-bg)}}
.admin-section-title{{margin:0 0 10px;font-size:13.5px;font-weight:600;color:var(--ink)}}
.admin-editions-form{{display:grid;gap:12px}}
.editions-checks{{display:flex;flex-wrap:wrap;gap:8px}}
.check-pill{{display:inline-flex;align-items:center;gap:6px;margin:0;padding:6px 10px;border:1px solid var(--border);border-radius:8px;background:var(--input-bg);font-size:12.5px;color:var(--ink);cursor:pointer}}
.check-pill input{{width:auto;height:auto;margin:0}}
.admin-editions-row{{display:grid;grid-template-columns:1fr auto;gap:10px;align-items:end}}
.admin-editions-row .field label{{margin-top:0}}
.admin-editions-row .btn{{height:40px;white-space:nowrap}}
table{{width:100%;border-collapse:collapse;margin-top:6px;font-size:13px}}
th,td{{text-align:left;padding:10px 8px;border-bottom:1px solid var(--border);font-weight:400}}
th{{color:var(--ink-3);font-size:11.5px;font-weight:500;letter-spacing:.04em}}
@media(hover:hover) and (pointer:fine){{
  .btn:hover{{border-color:var(--border-strong);background:var(--btn-sec-hover)}}
  .btn.primary:hover{{background:var(--btn-hover);border-color:var(--btn-hover)}}
  .footer-links a:hover{{color:var(--ink)}}
}}
@media(max-width:560px){{
  .wrap{{padding:24px 20px}}
  .admin-form,.admin-editions-row{{grid-template-columns:1fr}}
}}
@media(prefers-reduced-motion:reduce){{*,*::before,*::after{{transition:none!important}}}}
</style></head><body><main class="wrap"><div class="top-row"><div class="brand"><span class="dot"></span><span>wayne-apps.online · {html.escape(brand_suffix)}</span></div><div class="theme-dots" aria-label="切换登录页主题"><button type="button" class="theme-dot" data-ed="cyanotype-archive" style="background:#0E3A6E" title="03 普鲁士蓝晒"></button><button type="button" class="theme-dot" data-ed="woodblock-atelier" style="background:#C84231" title="01 和纸木刻"></button><button type="button" class="theme-dot" data-ed="kinetic-obsidian" style="background:#090a0d" title="02 黑曜石工作台"></button><button type="button" class="theme-dot" data-ed="cassette-riso" style="background:#F0544F" title="04 卡带孔版游乐场"></button></div></div>{body}</main>
<script>
(function(){{
  var colors={{"cyanotype-archive":"#0E3A6E","woodblock-atelier":"#F4F8FB","kinetic-obsidian":"#090a0d","cassette-riso":"#F6F2E9"}};
  var dots=document.querySelectorAll(".theme-dot");
  function setEd(ed){{
    if(!colors[ed]) return;
    document.documentElement.setAttribute("data-edition",ed);
    var m=document.getElementById("meta-theme-color");
    if(m) m.setAttribute("content",colors[ed]);
    try{{localStorage.setItem("wayne_id_edition",ed)}}catch(e){{}}
    dots.forEach(function(d){{d.classList.toggle("is-active",d.getAttribute("data-ed")===ed)}});
  }}
  var cur=document.documentElement.getAttribute("data-edition")||"{fallback_ed}";
  dots.forEach(function(d){{
    d.classList.toggle("is-active",d.getAttribute("data-ed")===cur);
    d.addEventListener("click",function(){{setEd(d.getAttribute("data-ed"))}});
  }});
}})();
</script></body></html>"""

    def simple(self, title, msg):
        return self.page(title, f'<h1>{html.escape(title)}</h1><p class="lead">{html.escape(msg)}</p><div class="footer-links"><a href="{PORTAL_URL}">← 返回门户</a><a href="/login">前往登录</a></div>')

    def _github_button(self, next_url="", label="使用 GitHub 登录"):
        if not self.github_enabled():
            return ""
        href = "/auth/github" + ("?" + urllib.parse.urlencode({"next": next_url}) if next_url else "")
        icon = (
            '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">'
            '<path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.1.78-.25.78-.55 '
            '0-.27-.01-1.17-.02-2.12-3.2.7-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 '
            '1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 '
            '0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.16 1.18.92-.26 1.9-.38 2.88-.39.98.01 '
            '1.96.13 2.88.39 2.2-1.49 3.16-1.18 3.16-1.18.63 1.58.23 2.75.12 3.04.74.8 1.18 1.83 1.18 3.08 0 4.41-2.69 '
            '5.38-5.26 5.67.41.36.78 1.06.78 2.14 0 1.55-.01 2.79-.01 3.17 0 .31.21.66.79.55A11.51 11.51 0 0 0 23.5 '
            '12C23.5 5.65 18.35.5 12 .5z"/></svg>'
        )
        return (
            '<div class="divider"><span>或</span></div>'
            f'<a class="btn github" href="{html.escape(href, quote=True)}">{icon}<span>{html.escape(label)}</span></a>'
        )

    def auth_page(self, q, error):
        hidden = "".join(
            f'<input type="hidden" name="{html.escape(k)}" value="{html.escape(str(v))}">'
            for k, v in q.items() if k not in ("username", "password"))
        err = f'<p class="err">{html.escape(error)}</p>' if error else ""
        auth_qs = urllib.parse.urlencode(q)
        gh_btn = self._github_button(next_url=f"/authorize?{auth_qs}", label="使用 GitHub 登录并继续")
        body = f"""<h1>授权登录</h1>
<p class="lead">正在为 <strong class="ink mono">{html.escape(q.get('client_id',''))}</strong> 授权访问 Wayne ID 身份。</p>
<form method="post" action="/authorize?{html.escape(auth_qs, quote=True)}">
  <label for="u">用户名</label><input id="u" name="username" autocomplete="username" required>
  <label for="p">密码</label><input id="p" name="password" type="password" autocomplete="current-password" required>
  {hidden}{err}
  <button type="submit" class="btn primary full">登录并继续</button>
</form>
{gh_btn}
<div class="footer-links"><a href="{PORTAL_URL}">← 返回门户</a><a href="/register">没有账号？注册</a></div>"""
        return self.page("授权登录 · Wayne ID", body)

    def register_page(self, ctx):
        nxt = ctx.get("next", "")
        nxt_esc = html.escape(nxt)
        login_href = "/login" + ("?" + urllib.parse.urlencode({"next": nxt}) if nxt else "")
        err = f'<p class="err">{html.escape(ctx.get("error",""))}</p>' if ctx.get("error") else ""
        ok, why = self.registration_open()
        if not ok:
            return self.page("暂未开放注册", f'<h1>暂未开放注册</h1><p class="lead">{html.escape(why)}</p><div class="footer-links"><a href="{PORTAL_URL}">← 返回门户</a><a href="{html.escape(login_href, quote=True)}">已有账号？登录</a></div>')
        gh_btn = self._github_button(next_url=nxt, label="使用 GitHub 一键注册并登录")
        body = f"""<h1>注册账号</h1>
<p class="lead">创建 Wayne ID 账号，通行门户与各子应用。</p>
<form method="post" action="/register">
  <input type="hidden" name="next" value="{nxt_esc}">
  <label for="u">用户名</label><input id="u" name="username" autocomplete="username" required>
  <label for="p">密码（至少 8 位）</label><input id="p" name="password" type="password" autocomplete="new-password" required>
  {err}<button type="submit" class="btn primary full">创建账号</button>
</form>
{gh_btn}
<div class="footer-links"><a href="{PORTAL_URL}">← 返回门户</a><a href="{html.escape(login_href, quote=True)}">已有账号？登录</a></div>"""
        return self.page("注册账号 · Wayne ID", body)

    def login_page(self, ctx):
        nxt = ctx.get("next", "")
        nxt_esc = html.escape(nxt)
        reg_href = "/register" + ("?" + urllib.parse.urlencode({"next": nxt}) if nxt else "")
        err = f'<p class="err">{html.escape(ctx.get("error",""))}</p>' if ctx.get("error") else ""
        gh_btn = self._github_button(next_url=nxt, label="使用 GitHub 登录")
        body = f"""<h1>登录</h1>
<p class="lead">使用 Wayne ID 账号，通行门户与各子应用。</p>
<form method="post" action="/login">
  <input type="hidden" name="next" value="{nxt_esc}">
  <label for="u">用户名</label><input id="u" name="username" autocomplete="username" required>
  <label for="p">密码</label><input id="p" name="password" type="password" autocomplete="current-password" required>
  {err}<button type="submit" class="btn primary full">登录</button>
</form>
{gh_btn}
<div class="footer-links"><a href="{PORTAL_URL}">← 返回门户</a><a href="{html.escape(reg_href, quote=True)}">没有账号？注册</a></div>"""
        return self.page("登录 · Wayne ID", body)
