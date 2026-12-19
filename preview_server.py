"""
preview_server.py  -  lets Claude's preview browser check the dashboard (you do not need it)
Serves only the dashboard's own files, only to this computer. The private Refresh key,
portfolio.json and everything else in the folder answer 404.
"""
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

PORT = int(os.environ.get("PORT", 8767))  # the preview picks another port when 8767 is taken
PAGE = "dashboard.html"


class Handler(SimpleHTTPRequestHandler):
    def send_head(self):
        path = unquote(urlsplit(self.path).path)
        if path == "/":
            self.send_response(302)
            self.send_header("Location", "/" + PAGE)
            self.end_headers()
            return None
        ok = path.endswith(".html") or path in ("/data.js", "/news.js", "/news_summary.js", "/settings.js", "/sw.js", "/manifest.webmanifest") or (path.startswith(("/js/", "/css/", "/icons/")) and ".." not in path)
        if not ok or self.headers.get("Host") not in (f"localhost:{PORT}", f"127.0.0.1:{PORT}"):
            self.send_error(404)
            return None
        return super().send_head()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    root = str(Path(__file__).resolve().parent)
    ThreadingHTTPServer(("127.0.0.1", PORT), lambda *a: Handler(*a, directory=root)).serve_forever()
