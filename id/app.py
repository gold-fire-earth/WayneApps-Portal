#!/usr/bin/env python3
"""id.wayne-apps.online —— 最小统一身份服务（零第三方依赖）。

只做四件事：
  1. /authorize  签发一次性授权码（授权码 + PKCE S256）
  2. /api/token  用授权码换短期 access token
  3. /api/me     子应用读取身份与权限
  4. /logout     服务端销毁会话

页面视觉与门户 www.wayne-apps.online 统一（Kinetic Obsidian 暗房风格）。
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
import urllib.parse

TOKEN_TTL = 900          # access token 15 分钟
CODE_TTL = 60            # 授权码 1 分钟
SESSION_TTL = 30 * 86400
COOKIE = "id_sid"
PORTAL_URL = "https://www.wayne-apps.online/"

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
                 clients=None, owner=None, allowed_origins=None):
        self.db_path = db_path
        self.base_url = base_url.rstrip("/")
        env_origins = [o.strip().rstrip("/") for o in os.environ.get("ID_ALLOWED_ORIGINS", "").split(",") if o.strip()]
        self.allowed_origins = [o.rstrip("/") for o in (allowed_origins or env_origins or [
            "https://www.wayne-apps.online",
            "https://wayne-apps.online",
            "https://health.wayne-apps.online",
        ])]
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

    def create_user(self, username, password, role="resident", name=None):
        sub = "u_" + secrets.token_hex(4)
        cur = self.db.execute(
            "INSERT INTO users (sub,username,password_hash,name,role,created_at) VALUES (?,?,?,?,?,?)",
            (sub, username, hash_password(password), name or username, role, now()))
        uid = cur.lastrowid
        uname = username
        self.db.execute(
            "INSERT INTO residents (user_id, resident_no, apartment_id, joined_at) VALUES (?,?,?,?)",
            (uid, self.next_resident_no(), self.assign_apartment(), now()))
        return uid, uname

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
        return {
            "sub": user["sub"], "preferred_username": user["username"],
            "name": user["name"] or user["username"],
            "resident_no": res["resident_no"] if res else None,
            "role": user["role"], "tier": tier, "apartment": apt,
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
        if method == "GET" and path == "/admin":
            return self.admin(ck)
        if method == "POST" and path == "/admin/window":
            return self.admin_window(form, ck)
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

    def portal_editions_get(self, headers):
        base = [("Content-Type", "application/json; charset=utf-8"),
                ("Cache-Control", "no-store")] + self._cors(headers)
        row = self.db.execute("SELECT value FROM portal_settings WHERE key='visible_editions'").fetchone()
        editions = json.loads(row["value"]) if row else None
        return 200, base, json.dumps({"visible_editions": editions}, ensure_ascii=False)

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
        except Exception:
            return 400, base, json.dumps({"error": "invalid_json"})
        self.db.execute(
            "INSERT INTO portal_settings (key, value, updated_at) VALUES ('visible_editions', ?, ?) "
            "ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at",
            (json.dumps(cleaned, ensure_ascii=False), now()),
        )
        self.db.commit()
        self.audit("portal_editions", me["id"], ",".join(cleaned))
        self.db.commit()
        return 200, base, json.dumps({"ok": True, "visible_editions": cleaned}, ensure_ascii=False)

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
        body = f"""<div class="brand"><span class="dot"></span><span>wayne-apps.online · id</span></div>
<h1>Wayne ID</h1>
<p class="lead">当前已登录为 <strong class="ink">{html.escape(str(ident.get("preferred_username") or ""))}</strong>。</p>
<div class="meta-box">
  <div class="meta-row"><span>角色</span><span>{role_label}</span></div>
  <div class="meta-row"><span>权限等级</span><span class="mono">tier {ident.get("tier")}</span></div>
  <div class="meta-row"><span>通行范围</span><span>门户 · 发票盒 · 日课</span></div>
</div>
<p class="sub">所有已接入的子应用均使用此账号统一认证，无需重复注册。</p>
<div class="actions">
  <a class="btn primary" href="{PORTAL_URL}">返回门户</a>
  {admin_btn}
  <a class="btn ghost" href="{html.escape(logout_url, quote=True)}">退出登录</a>
</div>"""
        return 200, [("Content-Type", "text/html; charset=utf-8")], self.page("Wayne ID · 账号", body)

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
        body = f"""<div class="brand"><span class="dot"></span><span>wayne-apps.online · admin</span></div>
<h1>管理后台</h1>
<p class="lead">账号 <strong class="ink mono">{len(rs)}</strong> 个 · 注册状态 <strong class="ink mono">{w['state']}</strong> · 已用名额 <strong class="ink mono">{w['used']}</strong></p>
<form method="post" action="/admin/window" class="admin-form">
  <div class="field"><label for="state">注册开关</label><select id="state" name="state">{options}</select></div>
  <div class="field"><label for="quota">名额上限</label><input id="quota" name="quota" placeholder="留空表示不限" value="{w['quota'] if w['quota'] is not None else ''}"></div>
  <button type="submit" class="btn primary">保存设置</button>
</form>
<table><thead><tr><th>编号</th><th>用户名</th><th>角色</th></tr></thead>
<tbody>{rows}</tbody></table>
<div class="footer-links"><a href="/">← 返回账号</a><a href="{PORTAL_URL}">返回门户</a></div>"""
        return 200, [("Content-Type", "text/html; charset=utf-8")], self.page("管理后台 · Wayne ID", body, wide=True)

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

    def page(self, title, body, wide=False):
        max_w = "640px" if wide else "440px"
        return f"""<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#090a0d">
<title>{html.escape(title)}</title>
<style>
:root{{
  --bg:#090a0d;--surface:#101217;--surface-el:#161921;
  --border:rgba(255,255,255,.085);--border-strong:rgba(255,255,255,.2);
  --ink:#eef0f4;--ink-2:#9aa2b1;--ink-3:#707889;
  --live:#34d399;--err:#e05a4d;--err-bg:rgba(224,90,77,.1);--err-bd:rgba(224,90,77,.28);
  --ease:cubic-bezier(.23,1,.32,1);
  --sans:-apple-system,BlinkMacSystemFont,"SF Pro Text","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;
  --mono:"SF Mono","JetBrains Mono",ui-monospace,Menlo,Monaco,Consolas,monospace;
}}
*,*::before,*::after{{box-sizing:border-box}}
html{{color-scheme:dark;background:var(--bg)}}
body{{
  margin:0;min-height:100vh;padding:28px 18px;
  display:flex;align-items:center;justify-content:center;
  background-color:var(--bg);
  background-image:radial-gradient(rgba(154,162,177,.13) 1px,transparent 1px);
  background-size:30px 30px;
  color:var(--ink);font:14.5px/1.65 var(--sans);-webkit-font-smoothing:antialiased;
}}
::selection{{background:rgba(238,240,244,.18);color:#fff}}
:focus-visible{{outline:2px solid var(--ink);outline-offset:2px}}
.wrap{{
  width:100%;max-width:{max_w};
  background:rgba(16,18,23,.92);border:1px solid var(--border);
  border-radius:16px;padding:30px 28px;
}}
.brand{{
  display:inline-flex;align-items:center;gap:8px;margin-bottom:20px;
  font:12px/1 var(--mono);color:var(--ink-3);letter-spacing:-.01em;
}}
.dot{{width:7px;height:7px;border-radius:50%;background:var(--live);flex-shrink:0}}
h1{{font-size:24px;font-weight:650;letter-spacing:-.025em;margin:0 0 8px;line-height:1.2}}
.lead{{margin:0 0 20px;font-size:14px;color:var(--ink-2);line-height:1.6}}
.sub{{margin:0 0 20px;font-size:13.5px;color:var(--ink-3);line-height:1.6}}
.ink{{color:var(--ink);font-weight:600}}
.mono{{font-family:var(--mono);font-variant-numeric:tabular-nums}}
label{{display:block;font-size:12.5px;color:var(--ink-2);margin:14px 0 6px;font-weight:500}}
input,select{{
  width:100%;height:40px;padding:0 12px;
  border:1px solid var(--border);border-radius:8px;
  background:var(--bg);color:var(--ink);font:14px var(--sans);
  transition:border-color 150ms var(--ease),background-color 150ms var(--ease);
}}
input:focus,select:focus{{border-color:var(--border-strong);outline:none;background:#0d0f14}}
.err{{
  margin:14px 0 0;padding:9px 12px;border-radius:8px;
  background:var(--err-bg);border:1px solid var(--err-bd);
  color:#f5a39a;font-size:13px;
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
  background:var(--ink);color:var(--bg);border-color:var(--ink);font-weight:600;
}}
.btn.full{{width:100%;margin-top:20px;height:40px}}
.btn.ghost{{background:transparent;color:var(--ink-2)}}
.actions{{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}}
.meta-box{{
  display:grid;gap:10px;padding:14px 16px;margin:0 0 18px;
  border:1px solid var(--border);border-radius:10px;background:rgba(9,10,13,.6);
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
table{{width:100%;border-collapse:collapse;margin-top:6px;font-size:13px}}
th,td{{text-align:left;padding:10px 8px;border-bottom:1px solid var(--border);font-weight:400}}
th{{color:var(--ink-3);font-size:11.5px;font-weight:500;letter-spacing:.04em}}
@media(hover:hover) and (pointer:fine){{
  .btn:hover{{border-color:var(--border-strong);background:#1c202a}}
  .btn.primary:hover{{background:#fff;border-color:#fff}}
  .footer-links a:hover{{color:var(--ink)}}
}}
@media(max-width:560px){{
  .wrap{{padding:24px 20px}}
  .admin-form{{grid-template-columns:1fr}}
}}
@media(prefers-reduced-motion:reduce){{*,*::before,*::after{{transition:none!important}}}}
</style></head><body><main class="wrap">{body}</main></body></html>"""

    def simple(self, title, msg):
        return self.page(title, f'<div class="brand"><span class="dot"></span><span>wayne-apps.online · id</span></div><h1>{html.escape(title)}</h1><p class="lead">{html.escape(msg)}</p><div class="footer-links"><a href="{PORTAL_URL}">← 返回门户</a><a href="/login">前往登录</a></div>')

    def auth_page(self, q, error):
        hidden = "".join(
            f'<input type="hidden" name="{html.escape(k)}" value="{html.escape(str(v))}">'
            for k, v in q.items() if k not in ("username", "password"))
        err = f'<p class="err">{html.escape(error)}</p>' if error else ""
        body = f"""<div class="brand"><span class="dot"></span><span>wayne-apps.online · id</span></div>
<h1>授权登录</h1>
<p class="lead">正在为 <strong class="ink mono">{html.escape(q.get('client_id',''))}</strong> 授权访问 Wayne ID 身份。</p>
<form method="post" action="/authorize?{html.escape(urllib.parse.urlencode(q), quote=True)}">
  <label for="u">用户名</label><input id="u" name="username" autocomplete="username" required>
  <label for="p">密码</label><input id="p" name="password" type="password" autocomplete="current-password" required>
  {hidden}{err}
  <button type="submit" class="btn primary full">登录并继续</button>
</form>
<div class="footer-links"><a href="{PORTAL_URL}">← 返回门户</a><a href="/register">没有账号？注册</a></div>"""
        return self.page("授权登录 · Wayne ID", body)

    def register_page(self, ctx):
        nxt = ctx.get("next", "")
        nxt_esc = html.escape(nxt)
        login_href = "/login" + ("?" + urllib.parse.urlencode({"next": nxt}) if nxt else "")
        err = f'<p class="err">{html.escape(ctx.get("error",""))}</p>' if ctx.get("error") else ""
        ok, why = self.registration_open()
        if not ok:
            return self.page("暂未开放注册", f'<div class="brand"><span class="dot"></span><span>wayne-apps.online · id</span></div><h1>暂未开放注册</h1><p class="lead">{html.escape(why)}</p><div class="footer-links"><a href="{PORTAL_URL}">← 返回门户</a><a href="{html.escape(login_href, quote=True)}">已有账号？登录</a></div>')
        body = f"""<div class="brand"><span class="dot"></span><span>wayne-apps.online · id</span></div>
<h1>注册账号</h1>
<p class="lead">创建 Wayne ID 账号，通行门户与各子应用。</p>
<form method="post" action="/register">
  <input type="hidden" name="next" value="{nxt_esc}">
  <label for="u">用户名</label><input id="u" name="username" autocomplete="username" required>
  <label for="p">密码（至少 8 位）</label><input id="p" name="password" type="password" autocomplete="new-password" required>
  {err}<button type="submit" class="btn primary full">创建账号</button>
</form>
<div class="footer-links"><a href="{PORTAL_URL}">← 返回门户</a><a href="{html.escape(login_href, quote=True)}">已有账号？登录</a></div>"""
        return self.page("注册账号 · Wayne ID", body)

    def login_page(self, ctx):
        nxt = ctx.get("next", "")
        nxt_esc = html.escape(nxt)
        reg_href = "/register" + ("?" + urllib.parse.urlencode({"next": nxt}) if nxt else "")
        err = f'<p class="err">{html.escape(ctx.get("error",""))}</p>' if ctx.get("error") else ""
        body = f"""<div class="brand"><span class="dot"></span><span>wayne-apps.online · id</span></div>
<h1>登录</h1>
<p class="lead">使用 Wayne ID 账号，通行门户与各子应用。</p>
<form method="post" action="/login">
  <input type="hidden" name="next" value="{nxt_esc}">
  <label for="u">用户名</label><input id="u" name="username" autocomplete="username" required>
  <label for="p">密码</label><input id="p" name="password" type="password" autocomplete="current-password" required>
  {err}<button type="submit" class="btn primary full">登录</button>
</form>
<div class="footer-links"><a href="{PORTAL_URL}">← 返回门户</a><a href="{html.escape(reg_href, quote=True)}">没有账号？注册</a></div>"""
        return self.page("登录 · Wayne ID", body)
