"""
refresh_helper.py  -  lets the dashboard's Refresh button run the updater
-------------------------------------------------------------------------
Start it by double-clicking "Start dashboard.bat" (it also opens the dashboard).

A web page opened from disk cannot start programs, so this small helper waits in the
background and runs permanent_dashboard_auto_updater.py when the dashboard asks for it.

  * It only listens on this computer (127.0.0.1) and only accepts requests carrying the
    secret key in refresh_helper_config.js, so websites cannot trigger it.
  * It can do three things: report status, run the updater, and renew js/export-source.js
    (the copy of the code that the Export button needs). Nothing else.
  * It writes data.json and data.js only; the dashboard HTML is not changed.
  * With --update-once it runs the updater and stops. The Windows task "Ekonomi dashboard
    update" uses this on weekday evenings.
  * It stops by itself after 12 hours without contact from the dashboard.

No third-party packages are needed here (the updater itself needs yfinance).
"""
import argparse
import hmac
import json
import os
import re
import secrets
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HTML = ROOT / "dashboard.html"
UPDATER = ROOT / "permanent_dashboard_auto_updater.py"
CONFIG = ROOT / "refresh_helper_config.js"
LOG = ROOT / "refresh_helper.log"
PORT = 8766
MAX_RUN_SECONDS = 15 * 60
IDLE_STOP_SECONDS = 12 * 3600

lock = threading.Lock()
state = {"running": False, "done": 0, "total": 0, "error": None}
last_contact = time.time()


def generated_at() -> int:
    """Time stamp of the current data, read from the start of data.json."""
    try:
        with (ROOT / "data.json").open(encoding="utf-8") as fh:
            m = re.search(r'"generatedAtMs":(\d+)', fh.read(400))
        return int(m.group(1)) if m else 0
    except OSError:
        return 0


def load_token() -> str:
    """Keeps the same key between runs, so an open dashboard keeps working after a restart."""
    if CONFIG.exists():
        m = re.search(r'"token":\s*"([A-Za-z0-9_-]{32,})"', CONFIG.read_text(encoding="utf-8"))
        if m:
            return m.group(1)
    return secrets.token_urlsafe(32)


def renew_export_source() -> str:
    """Keeps the Export button working after the code has changed. Returns an error text, or ""."""
    try:
        from build_export_source import build
        build(HTML)
        return ""
    except Exception as exc:
        return str(exc)[:200]


def run_updater() -> None:
    before, error, lines = generated_at(), None, []
    try:
        env = dict(os.environ, PYTHONIOENCODING="utf-8", PYTHONDONTWRITEBYTECODE="1")
        proc = subprocess.Popen(
            [sys.executable, "-u", str(UPDATER), "--html", str(HTML), "--no-embed"],
            cwd=ROOT, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
            encoding="utf-8", errors="replace", creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        timer = threading.Timer(MAX_RUN_SECONDS, proc.kill)
        timer.start()
        try:
            for line in proc.stdout:
                lines.append(line.rstrip())
                m = re.match(r"Refreshing (\d+) securities", line)
                with lock:
                    if m:
                        state["total"] = int(m.group(1))
                    elif line.startswith("  ["):
                        state["done"] = min(state["done"] + 1, state["total"])
            proc.wait()
        finally:
            timer.cancel()
        if proc.returncode != 0:
            error = next((x for x in reversed(lines) if x.strip()), "The updater stopped unexpectedly.")[:200]
        elif generated_at() == before:
            error = "No prices were received. Check your internet connection."
    except Exception as exc:
        error = str(exc)[:200]
    try:
        LOG.write_text(time.strftime("%Y-%m-%d %H:%M:%S\n") + "\n".join(lines) + (f"\nERROR: {error}\n" if error else "\n"), encoding="utf-8")
    except OSError:
        pass
    with lock:
        state.update(running=False, error=error)


class Handler(BaseHTTPRequestHandler):
    token = ""

    def reply(self, code: int, body=None) -> None:
        data = json.dumps(body or {}).encode("utf-8")
        self.send_response(code)
        # A page opened from disk has the origin "null"; the key is what grants access.
        self.send_header("Access-Control-Allow-Origin", "null")
        self.send_header("Access-Control-Allow-Headers", "X-Dashboard-Key")
        self.send_header("Access-Control-Allow-Methods", "GET, POST")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def allowed(self) -> bool:
        global last_contact
        key = self.headers.get("X-Dashboard-Key", "")
        if self.headers.get("Host") != f"127.0.0.1:{PORT}" or not hmac.compare_digest(key.encode(), self.token.encode()):
            self.reply(403, {"error": "Not allowed"})
            return False
        last_contact = time.time()
        return True

    def status(self):
        with lock:
            return dict(state, generatedAtMs=generated_at())

    def do_OPTIONS(self):
        self.reply(204)

    def do_GET(self):
        if self.allowed():
            self.reply(200, self.status()) if self.path == "/status" else self.reply(404)

    def do_POST(self):
        if not self.allowed():
            return
        if self.path == "/export-source":
            error = renew_export_source()
            self.reply(500 if error else 200, {"error": error})
            return
        if self.path != "/refresh":
            self.reply(404)
            return
        with lock:
            start = not state["running"]
            if start:
                state.update(running=True, done=0, total=0, error=None)
        if start:
            threading.Thread(target=run_updater, daemon=True).start()
        self.reply(202, self.status())

    def log_message(self, *args):
        pass


class Server(ThreadingHTTPServer):
    allow_reuse_address = False  # on Windows, reuse would let two helpers share the port
    daemon_threads = True


def stop_when_idle(server: Server) -> None:
    while True:
        time.sleep(60)
        with lock:
            running = state["running"]
        if not running and time.time() - last_contact > IDLE_STOP_SECONDS:
            server.shutdown()
            return


def main() -> None:
    ap = argparse.ArgumentParser(description="Background helper for the dashboard's Refresh button.")
    ap.add_argument("--no-open", action="store_true", help="do not open the dashboard in the browser")
    ap.add_argument("--update-once", action="store_true", help="run the updater once and stop (used by the scheduled task)")
    args = ap.parse_args()
    if args.update_once:
        run_updater()
        sys.exit(1 if state["error"] else 0)  # details are in refresh_helper.log
    renew_export_source()
    server = None
    try:
        server = Server(("127.0.0.1", PORT), Handler)
    except OSError:
        pass  # already running: just open the dashboard below
    if server:
        Handler.token = load_token()
        CONFIG.write_text("// Private key for the Refresh button. Do not share this file.\nwindow.DASHBOARD_HELPER = "
                          + json.dumps({"port": PORT, "token": Handler.token}) + ";\n", encoding="utf-8")
    if not args.no_open:
        os.startfile(HTML)
    if server:
        threading.Thread(target=stop_when_idle, args=(server,), daemon=True).start()
        server.serve_forever()


if __name__ == "__main__":
    main()
