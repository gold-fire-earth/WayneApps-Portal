"""零第三方依赖的契约测试：python3 -m unittest -v"""
import base64
import hashlib
import secrets
import unittest
import urllib.parse

from app import App, COOKIE, now

CLIENT_ID = "fapiaohe"
REDIRECT = "http://127.0.0.1/callback"
SECRET = "s3cret"
VERIFIER = secrets.token_urlsafe(48)
CHALLENGE = base64.urlsafe_b64encode(hashlib.sha256(VERIFIER.encode()).digest()).rstrip(b"=").decode()


class T(unittest.TestCase):
    def setUp(self):
        self.app = App(":memory:", "http://127.0.0.1", 
                       clients=[{"id": CLIENT_ID, "redirect_uri": REDIRECT,
                                 "required_tier": 2, "secret": SECRET}],
                       owner=("wayne", "correcthorsebatterystaple"))

    def post(self, path, form, query=""):
        return self.app.handle("POST", path, query,
                               {"content-type": "application/x-www-form-urlencoded"},
                               urllib.parse.urlencode(form), {})

    def authorize(self, user="wayne", pw="correcthorsebatterystaple", overrides=None):
        q = {"client_id": CLIENT_ID, "redirect_uri": REDIRECT, "response_type": "code",
             "state": "state-123", "code_challenge": CHALLENGE, "code_challenge_method": "S256"}
        q.update(overrides or {})
        st, hd, body = self.app.handle("POST", "/authorize", urllib.parse.urlencode(q),
            {"content-type": "application/x-www-form-urlencoded"},
            urllib.parse.urlencode({**q, "username": user, "password": pw}), {})
        self.assertEqual(st, 302, body[:300])
        loc = dict(hd)["Location"]
        return urllib.parse.parse_qs(urllib.parse.urlparse(loc).query), dict(hd)

    def token(self, code, verifier=VERIFIER, redirect=REDIRECT, client=CLIENT_ID, secret=SECRET):
        form = {"grant_type": "authorization_code", "code": code,
                "redirect_uri": redirect, "code_verifier": verifier,
                "client_id": client, "client_secret": secret}
        st, hd, body = self.app.handle("POST", "/api/token", "",
            {"content-type": "application/x-www-form-urlencoded"}, urllib.parse.urlencode(form), {})
        return st, __import__("json").loads(body)

    def me(self, token):
        st, hd, body = self.app.handle("GET", "/api/me", "",
                                       {"authorization": "Bearer " + token}, "", {})
        return st, __import__("json").loads(body)

    # ---------- 用例 ----------
    def test_01_owner_and_apartment(self):
        u = self.app.db.execute("SELECT * FROM users WHERE username='wayne'").fetchone()
        self.assertEqual(u["role"], "owner")
        r = self.app.db.execute("SELECT * FROM residents WHERE user_id=?", (u["id"],)).fetchone()
        self.assertEqual(r["resident_no"], 1)
        self.assertIsNotNone(r["apartment_id"])

    def test_02_full_flow(self):
        params, hd = self.authorize()
        code = params["code"][0]
        self.assertEqual(params["state"][0], "state-123")
        self.assertIn("id_sid", hd["Set-Cookie"])
        st, tok = self.token(code)
        self.assertEqual(st, 200, tok)
        st, me = self.me(tok["access_token"])
        self.assertEqual(st, 200, me)
        self.assertEqual(me["resident_no"], 1)
        self.assertEqual(me["role"], "owner")
        self.assertEqual(me["apartment"]["building"], "A")
        self.assertIn("fapiaohe:read", me["entitlements"])

    def test_03_code_single_use(self):
        code = self.authorize()[0]["code"][0]
        self.assertEqual(self.token(code)[0], 200)
        self.assertEqual(self.token(code)[0], 400)

    def test_04_pkce_wrong(self):
        code = self.authorize()[0]["code"][0]
        st, d = self.token(code, verifier=secrets.token_urlsafe(40))
        self.assertEqual(st, 400)
        self.assertEqual(d["error"], "invalid_grant")

    def test_05_redirect_mismatch(self):
        q = {"client_id": CLIENT_ID, "redirect_uri": "http://evil.example/cb",
             "response_type": "code", "state": "s", "code_challenge": CHALLENGE,
             "code_challenge_method": "S256"}
        st, hd, body = self.app.handle("GET", "/authorize", urllib.parse.urlencode(q), {}, "", {})
        self.assertEqual(st, 400)

    def test_06_bad_state(self):
        # state 为空 → 按 OAuth 规范回到 redirect_uri 并带 error，不建会话
        q = {"client_id": CLIENT_ID, "redirect_uri": REDIRECT, "response_type": "code",
             "state": "", "code_challenge": CHALLENGE, "code_challenge_method": "S256"}
        st, hd, _ = self.app.handle("GET", "/authorize", urllib.parse.urlencode(q), {}, "", {})
        self.assertEqual(st, 302)
        loc = dict(hd)["Location"]
        self.assertIn("error=invalid_request", loc)
        self.assertNotIn("code=", loc)

    def test_07_registration_auto_assign(self):
        st, hd, body = self.post("/register", {"username": "newbie", "password": "longenough1"})
        self.assertEqual(st, 302, body[:200])
        u = self.app.db.execute("SELECT * FROM users WHERE username='newbie'").fetchone()
        r = self.app.db.execute("SELECT * FROM residents WHERE user_id=?", (u["id"],)).fetchone()
        self.assertEqual(r["resident_no"], 2)
        self.assertIsNotNone(r["apartment_id"])
        w = self.app.db.execute("SELECT * FROM windows WHERE id=1").fetchone()
        self.assertEqual(w["used"], 1)

    def test_08_resident_no_never_reused(self):
        for name in ("a_user", "b_user"):
            self.post("/register", {"username": name, "password": "longenough1"})
        r = self.app.db.execute("SELECT MAX(resident_no) v FROM residents").fetchone()
        self.assertEqual(r["v"], 3)

    def test_09_window_closed(self):
        self.app.db.execute("UPDATE windows SET state='CLOSED'")
        st, hd, body = self.post("/register", {"username": "late", "password": "longenough1"})
        self.assertEqual(st, 409)

    def test_10_logout_kills_session(self):
        params, hd = self.authorize()
        sid = hd["Set-Cookie"].split(";")[0].split("=", 1)[1]
        self.assertIsNotNone(self.app.session_user(sid))
        st, h2, _ = self.app.handle("GET", "/logout", "", {}, "", {COOKIE: sid})
        self.assertEqual(st, 302)
        self.assertIsNone(self.app.session_user(sid))

    def test_11_admin_roles(self):
        st, hd, _ = self.app.handle("GET", "/admin", "", {}, "", {})
        self.assertEqual(st, 302)
        self.post("/register", {"username": "ordinary", "password": "longenough1"})
        u = self.app.db.execute("SELECT id FROM users WHERE username='ordinary'").fetchone()
        sid = self.app.new_session(u["id"])
        st, hd, _ = self.app.handle("GET", "/admin", "", {}, "", {COOKIE: sid})
        self.assertEqual(st, 403)

    def test_12_invalid_token(self):
        st, d = self.me("garbage")
        self.assertEqual(st, 401)

    # ---------- 门户账号登录 / 会话读取 ----------
    def test_13_standalone_login_and_session(self):
        st, hd, _ = self.app.handle("GET", "/", "", {}, "", {})
        self.assertEqual(st, 302)
        self.assertEqual(dict(hd)["Location"], "/login")
        st, hd, body = self.post("/login", {"username": "wayne", "password": "correcthorsebatterystaple",
                                            "next": "https://health.wayne-apps.online/"})
        self.assertEqual(st, 302, body[:200])
        self.assertEqual(dict(hd)["Location"], "https://health.wayne-apps.online/")
        sid = dict(hd)["Set-Cookie"].split(";")[0].split("=", 1)[1]
        st, hd, body = self.app.handle("GET", "/api/session", "", {"origin": "https://health.wayne-apps.online"},
                                       "", {COOKIE: sid})
        self.assertEqual(st, 200)
        data = __import__("json").loads(body)
        self.assertEqual(data["preferred_username"], "wayne")
        self.assertEqual(data["authenticated"], True)
        h = dict(hd)
        self.assertEqual(h["Access-Control-Allow-Origin"], "https://health.wayne-apps.online")
        self.assertEqual(h["Access-Control-Allow-Credentials"], "true")
        st, hd, _ = self.app.handle("GET", "/api/session", "", {"origin": "https://health.wayne-apps.online"}, "", {})
        self.assertEqual(st, 401)
        self.assertEqual(dict(hd)["Access-Control-Allow-Origin"], "https://health.wayne-apps.online")

    def test_14_safe_next(self):
        for bad in ("//evil.example/", "https://evil.example/", "javascript:alert(1)"):
            st, hd, _ = self.post("/login", {"username": "wayne", "password": "correcthorsebatterystaple", "next": bad})
            self.assertEqual(st, 302)
            self.assertEqual(dict(hd)["Location"], "/", bad)
        st, hd, _ = self.post("/login", {"username": "wayne", "password": "wrong", "next": "/admin"})
        self.assertEqual(st, 200)
        self.assertIn("用户名或密码不正确", _)

    def test_15_home_and_cors(self):
        st, hd, _ = self.post("/login", {"username": "wayne", "password": "correcthorsebatterystaple"})
        sid = dict(hd)["Set-Cookie"].split(";")[0].split("=", 1)[1]
        st, hd, body = self.app.handle("GET", "/", "", {}, "", {COOKIE: sid})
        self.assertEqual(st, 200)
        self.assertIn("wayne", body)
        self.assertIn("/admin", body)
        st, hd, _ = self.app.handle("OPTIONS", "/api/session", "", {"origin": "https://www.wayne-apps.online"}, "", {})
        self.assertEqual(st, 204)
        self.assertEqual(dict(hd)["Access-Control-Allow-Methods"], "GET, OPTIONS")
        st, hd, _ = self.app.handle("GET", "/api/session", "", {"origin": "https://evil.example"}, "", {})
        self.assertNotIn("Access-Control-Allow-Origin", dict(hd))


if __name__ == "__main__":
    unittest.main(verbosity=2)
