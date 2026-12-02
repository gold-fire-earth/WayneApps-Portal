#!/usr/bin/env python3
"""对着真实运行中的 id 服务，完整走一遍 fapiaohe 的授权码流程。

模拟三方：浏览器（登录表单）→ 发票盒服务端（换 token）→ id（取身份）。
用法：python3 e2e_flow.py [id_base] [username] [password]
"""
import base64
import hashlib
import json
import secrets
import sys
import urllib.parse
import urllib.request
import http.cookiejar

ID = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8100"
USER = sys.argv[2] if len(sys.argv) > 2 else "wayne"
PW = sys.argv[3] if len(sys.argv) > 3 else "island2026"

CLIENT_ID = "fapiaohe"
SECRET = "fapiaohe-dev-secret"
REDIRECT = "http://127.0.0.1:8000/auth/callback"

class NoRedirect(urllib.request.HTTPRedirectHandler):
    """不跟随 302：我们要检查 Location 里的 code"""
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


jar = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(
    urllib.request.HTTPCookieProcessor(jar), NoRedirect)
opener.addheaders = [("User-Agent", "e2e-flow")]


def req(method, url, data=None, headers=None):
    body = urllib.parse.urlencode(data).encode() if data else None
    r = urllib.request.Request(url, data=body, method=method, headers=headers or {})
    if body:
        r.add_header("Content-Type", "application/x-www-form-urlencoded")
    try:
        with opener.open(r) as resp:
            return resp.status, dict(resp.headers), resp.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read().decode()


verifier = secrets.token_urlsafe(48)
challenge = base64.urlsafe_b64encode(
    hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
state = secrets.token_urlsafe(16)

q = {
    "client_id": CLIENT_ID, "redirect_uri": REDIRECT, "response_type": "code",
    "scope": "openid", "state": state,
    "code_challenge": challenge, "code_challenge_method": "S256",
}
base_q = urllib.parse.urlencode(q)

print("① GET /authorize（未登录应返回登录页）")
st, _, body = req("GET", f"{ID}/authorize?{base_q}")
print("   status", st, "| 含登录表单:", "出示通行证" in body or "登录" in body)

print("② POST /authorize（提交账号密码）")
st, hd, body = req("POST", f"{ID}/authorize?{base_q}",
                   {**q, "username": USER, "password": PW})
loc = hd.get("Location", "")
code = urllib.parse.parse_qs(urllib.parse.urlparse(loc).query).get("code", [""])[0]
print("   status", st, "| 跳回:", loc.split("?")[0], "| state 一致:", state in loc)
if not code:
    print("   !! 没有拿到 code，响应片段:", body[:200])
    sys.exit(1)

print("③ POST /api/token（服务端换令牌）")
form = {"grant_type": "authorization_code", "code": code,
        "redirect_uri": REDIRECT, "code_verifier": verifier}
basic = base64.b64encode(f"{CLIENT_ID}:{SECRET}".encode()).decode()
st, _, body = req("POST", f"{ID}/api/token", form, {"Authorization": "Basic " + basic})
print("   status", st)
tok = json.loads(body)
access = tok.get("access_token", "")
print("   token_type:", tok.get("token_type"), "| expires_in:", tok.get("expires_in"))

print("④ GET /api/me（读取身份）")
st, _, body = req("GET", f"{ID}/api/me", None, {"Authorization": "Bearer " + access})
print("   status", st)
me = json.loads(body)
for k in ("sub", "preferred_username", "resident_no", "role", "tier", "apartment", "entitlements"):
    print(f"   {k:18} {me.get(k)}")

print("⑤ 重放同一个 code（必须失败）")
st, _, body = req("POST", f"{ID}/api/token", form, {"Authorization": "Basic " + basic})
print("   status", st, "| error:", json.loads(body).get("error") if body.startswith("{") else body[:60])

print("\n结论：", "全流程通过 ✓" if (me.get("sub") and me.get("resident_no")) else "失败 ✗")
