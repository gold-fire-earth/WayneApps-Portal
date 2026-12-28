#!/usr/bin/env python3
"""HTTP 外壳：把 App.handle 暴露成真正的服务。零第三方依赖。"""
import os
import sys
import urllib.parse
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from app import App, COOKIE

_ORIGINS = [o.strip().rstrip("/") for o in os.environ.get("ID_ALLOWED_ORIGINS", "").split(",") if o.strip()]

APP = App(
    db_path=os.environ.get("ID_DB", os.path.join(os.path.dirname(__file__), "data", "id.db")),
    base_url=os.environ.get("ID_BASE", "http://127.0.0.1:8100"),
    allowed_origins=_ORIGINS or None,
    clients=[{
        "id": os.environ.get("ID_BOOTSTRAP_CLIENT_ID", "fapiaohe"),
        "redirect_uri": os.environ.get("ID_BOOTSTRAP_REDIRECT_URI", "http://127.0.0.1:8100/callback"),
        "name": "发票盒",
        "required_tier": 2,
        "secret": os.environ.get("ID_BOOTSTRAP_CLIENT_SECRET", "dev-secret-change-me"),
    }],
    owner=(os.environ.get("ID_OWNER_USERNAME"), os.environ.get("ID_OWNER_PASSWORD")),
    github=(os.environ.get("ID_GITHUB_CLIENT_ID"), os.environ.get("ID_GITHUB_CLIENT_SECRET")),
)


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def _cookies(self):
        jar = SimpleCookie()
        try:
            jar.load(self.headers.get("Cookie", ""))
        except Exception:
            pass
        return {k: m.value for k, m in jar.items()}

    def _handle(self, method):
        parsed = urllib.parse.urlparse(self.path)
        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length).decode("utf-8") if length else ""
        headers = {k.lower(): v for k, v in self.headers.items()}
        status, hdrs, payload = APP.handle(method, parsed.path, parsed.query, headers, body, self._cookies())
        data = payload.encode("utf-8")
        self.send_response(status)
        for k, v in hdrs:
            self.send_header(k, v)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        if method != "HEAD":
            self.wfile.write(data)

    def do_GET(self):
        self._handle("GET")

    def do_POST(self):
        self._handle("POST")

    def do_HEAD(self):
        self._handle("HEAD")

    def do_OPTIONS(self):
        self._handle("OPTIONS")

    def log_message(self, fmt, *args):
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))


if __name__ == "__main__":
    port = int(os.environ.get("ID_PORT", "8100"))
    host = os.environ.get("ID_HOST", "127.0.0.1")
    db_dir = os.path.dirname(APP.db_path)
    if db_dir:
        os.makedirs(db_dir, exist_ok=True)
    print(f"id service: http://{host}:{port}", flush=True)
    ThreadingHTTPServer((host, port), Handler).serve_forever()
