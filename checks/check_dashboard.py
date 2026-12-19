"""
checks/check_dashboard.py  -  looks for broken pages before a change is merged.

GitHub runs this on every pull request (see .github/workflows/checks.yml). You can also run it
yourself:

    py -m pip install playwright
    py -m playwright install chromium
    py checks/check_dashboard.py

It does five checks and prints one line per problem:
  1. Python syntax: every .py file in the repository must compile.
  2. Missing files: every local file the HTML pages load (<script src>, <link href>, <img src>)
     and every local link or picture in the .md guides must exist.
  3. Export copy: build_export_source.py must run without an error.
  4. Browser: opens dashboard.html straight from disk (file://, the way you open it), normally,
     in demo mode and at phone width, visits every tab and sub-tab, and fails on JavaScript
     errors and on files that fail to load.

  5. Installable app: serves the folder on http://127.0.0.1 (a phone needs a web address to
     install it), checks manifest.webmanifest and its icons, waits for the service worker
     (sw.js) and opens the page again with the network switched off.

It only reads the dashboard. Nothing is changed except the git-ignored js/export-source.js.
The browser starts with empty saved data, so your own holdings are never involved.
"""
import os
import re
import subprocess
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent.parent

# Files the dashboard may load that are not in the repository on purpose (git-ignored: made by a
# refresh or private). The page works without them, so a missing one is not an error.
OPTIONAL_FILES = {"data.js", "news.js", "news_summary.js", "refresh_helper_config.js"}

# Folders that are never checked (old copies, private files, the demo copy).
SKIP_DIRS = {".git", "backups", "old", "demo_site", "insights", "node_modules", "__pycache__"}

# Console messages that are expected and harmless.
IGNORED_CONSOLE = (
    "cdn.tailwindcss.com should not be used in production",  # Tailwind's own warning
)

# Views (tabs) to visit, as named in switchTab in js/app.js.
VIEWS = ["overview", "holdings", "stocks", "funds", "etfs", "compare", "savings",
         "portfolio", "winners", "lab", "health"]

problems = []


def problem(check, text):
    problems.append(f"[{check}] {text}")
    print(f"  FAIL  {text}")


def repo_files(suffixes):
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for name in filenames:
            if name.endswith(suffixes):
                yield Path(dirpath) / name


def rel(path):
    return path.relative_to(ROOT).as_posix()


# 1. Python syntax ---------------------------------------------------------------------------
def check_python():
    print("1. Python syntax")
    for path in sorted(repo_files((".py",))):
        try:
            compile(path.read_bytes(), str(path), "exec")  # checks syntax only, writes nothing
        except SyntaxError as e:
            problem("python", f"{rel(path)} line {e.lineno}: {e.msg}")
    print("   done")


# 2. Missing files ---------------------------------------------------------------------------
class LinkFinder(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        for key in ("src", "href"):
            if a.get(key) and tag in ("script", "link", "img", "a", "iframe", "source"):
                self.links.append((self.getpos()[0], a[key]))


def is_local(link):
    parts = urlsplit(link)
    return not parts.scheme and not parts.netloc and parts.path and not link.startswith("#")


def check_local(check, source, line, link):
    target = (source.parent / unquote(urlsplit(link).path)).resolve()
    if rel(source) == "dashboard.html" and link in OPTIONAL_FILES:
        return
    if not target.exists():
        problem(check, f"{rel(source)} line {line}: '{link}' does not exist")


def check_files():
    print("2. Missing files")
    for page in sorted(repo_files((".html",))):
        finder = LinkFinder()
        finder.feed(page.read_text(encoding="utf-8"))
        for line, link in finder.links:
            if is_local(link):
                check_local("files", page, line, link)
    md_link = re.compile(r"!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+\"[^\"]*\")?\s*\)")
    for doc in sorted(repo_files((".md",))):
        in_code = False
        for n, text in enumerate(doc.read_text(encoding="utf-8").splitlines(), 1):
            if text.lstrip().startswith("```"):
                in_code = not in_code
            if in_code:
                continue
            for link in md_link.findall(re.sub(r"`[^`]*`", "", text)):
                if is_local(link):
                    check_local("files", doc, n, link)
    print("   done")


# 3. Export copy -----------------------------------------------------------------------------
def check_export():
    print("3. Export copy (build_export_source.py)")
    done = subprocess.run([sys.executable, str(ROOT / "build_export_source.py")], cwd=ROOT,
                          capture_output=True, text=True)
    if done.returncode != 0:
        problem("export", "build_export_source.py stopped with an error:\n"
                + (done.stderr or done.stdout).strip())
    print("   done")


# 4. Browser ---------------------------------------------------------------------------------
def place(stack):
    """The file and line where a JavaScript error happened, such as ' (in js/savings.js line 12)'."""
    m = re.search(r"file://[^\s)]*?/([^/\s)]+/[^/\s)]+|[^/\s)]+):(\d+):\d+", stack or "")
    if not m:
        return ""
    path = unquote(m.group(0)[len("file://"):].rsplit(":", 2)[0])
    try:
        path = Path(path).resolve().relative_to(ROOT).as_posix()
    except ValueError:
        pass
    return f" (in {path} line {m.group(2)})"


def check_browser():
    print("4. Browser (dashboard.html from disk)")
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        problem("browser", "Playwright is not installed: run  py -m pip install playwright  "
                "and  py -m playwright install chromium")
        return

    page_url = (ROOT / "dashboard.html").as_uri()
    runs = [
        ("normal", page_url, {"width": 1366, "height": 900}),
        ("demo mode", page_url + "?demo", {"width": 1366, "height": 900}),
        ("phone, demo mode", page_url + "?demo", {"width": 390, "height": 844}),
    ]
    with sync_playwright() as pw:
        launch = {}
        if os.environ.get("CHROMIUM_PATH"):
            launch["executable_path"] = os.environ["CHROMIUM_PATH"]
        browser = pw.chromium.launch(**launch)
        for name, url, size in runs:
            print(f"   {name}")
            context = browser.new_context(viewport=size)  # a fresh, empty localStorage each time
            page = context.new_page()
            where = {"at": "page load"}

            def on_console(msg, where=where, name=name):
                if msg.type != "error" or any(s in msg.text for s in IGNORED_CONSOLE):
                    return
                # Chromium reports a missing file as a console error; those are checked below.
                if "ERR_FILE_NOT_FOUND" in msg.text or "Failed to load resource" in msg.text:
                    return
                problem("browser", f"{name}, {where['at']}: console error: {msg.text}")

            def on_pageerror(err, where=where, name=name):
                problem("browser", f"{name}, {where['at']}: JavaScript error: {err}{place(err.stack)}")

            def on_failed(req, where=where, name=name):
                path = urlsplit(req.url)
                if path.scheme == "file":
                    file = Path(unquote(path.path))
                    try:
                        local = file.resolve().relative_to(ROOT).as_posix()
                    except ValueError:
                        local = str(file)
                    if local in OPTIONAL_FILES:
                        return
                    problem("browser", f"{name}, {where['at']}: could not load {local}")
                else:
                    problem("browser", f"{name}, {where['at']}: could not load {req.url} "
                            f"({req.failure})")

            page.on("console", on_console)
            page.on("pageerror", on_pageerror)
            page.on("requestfailed", on_failed)

            page.goto(url, wait_until="load")
            page.wait_for_timeout(1500)
            # The first-run setup wizard opens by itself in an empty browser; close it.
            page.evaluate("document.querySelectorAll('dialog[open]').forEach(d => d.close())")

            if not page.evaluate("typeof switchTab === 'function'"):
                problem("browser", f"{name}: switchTab is missing, so js/app.js did not load")
                context.close()
                continue

            def run(script, arg, name=name, where=where):
                # An error thrown straight away by the dashboard's code shows up here.
                try:
                    page.evaluate(script, arg)
                except Exception as e:
                    text = str(e).replace("Page.evaluate: ", "")
                    problem("browser", f"{name}, {where['at']}: JavaScript error: "
                            + text.split("\n")[0] + place(text))

            for view in VIEWS:
                where["at"] = f"tab '{view}'"
                run("v => switchTab(v)", view)
                page.wait_for_timeout(400)
                if page.evaluate("v => !document.getElementById('view-' + v)", view):
                    problem("browser", f"{name}: there is no <div id=\"view-{view}\">")
                    continue
                # Open each sub-tab of the tab once.
                buttons = page.evaluate(
                    "v => [...document.querySelectorAll('#view-' + v + ' [data-subtab]')]"
                    ".map(b => b.dataset.subtab)", view)
                for panel in buttons:
                    where["at"] = f"tab '{view}', sub-tab '{panel}'"
                    run("p => document.querySelector('[data-subtab=\"' + p + '\"]').click()", panel)
                    page.wait_for_timeout(150)
            context.close()
        browser.close()
    print("   done")


# 5. Installable app (PWA) ---------------------------------------------------------------------
def check_pwa():
    print("5. Installable app (manifest, icons, offline copy)")
    import json
    import threading
    from functools import partial
    from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

    try:
        manifest = json.loads((ROOT / "manifest.webmanifest").read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        problem("pwa", f"manifest.webmanifest cannot be read: {e}")
        return
    for key in ("name", "short_name", "start_url", "display", "icons"):
        if not manifest.get(key):
            problem("pwa", f"manifest.webmanifest has no '{key}'")
    sizes = {i.get("sizes") for i in manifest.get("icons", [])}
    if not {"192x192", "512x512"} <= sizes:
        problem("pwa", "manifest.webmanifest needs a 192x192 and a 512x512 icon")
    for icon in manifest.get("icons", []):
        if not (ROOT / icon.get("src", "")).is_file():
            problem("pwa", f"manifest.webmanifest: icon '{icon.get('src')}' does not exist")

    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        return  # already reported by the browser check

    class Quiet(SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_address[1]}/dashboard.html?demo"
    try:
        with sync_playwright() as pw:
            launch = {}
            if os.environ.get("CHROMIUM_PATH"):
                launch["executable_path"] = os.environ["CHROMIUM_PATH"]
            browser = pw.chromium.launch(**launch)
            context = browser.new_context()
            page = context.new_page()
            errors = []
            page.on("pageerror", lambda err: errors.append(str(err)))
            page.goto(url, wait_until="load")
            if not page.evaluate("!!document.querySelector('link[rel=manifest]')"):
                problem("pwa", "js/pwa.js did not add the manifest link on http://")
            try:
                page.wait_for_function("navigator.serviceWorker && navigator.serviceWorker.controller",
                                       timeout=20000)
            except Exception:
                problem("pwa", "the service worker (sw.js) did not start")
                browser.close()
                return
            context.set_offline(True)
            page.reload(wait_until="load")
            page.wait_for_timeout(1500)
            if not page.evaluate("typeof switchTab === 'function'"):
                problem("pwa", "offline, the page did not open from the saved copy")
            for err in errors:
                problem("pwa", f"JavaScript error on http://: {err}")
            browser.close()
    finally:
        server.shutdown()
    print("   done")


def main():
    print(f"Checking {ROOT}\n")
    check_python()
    check_files()
    check_export()
    check_browser()
    check_pwa()
    print()
    summary = os.environ.get("GITHUB_STEP_SUMMARY")  # the result page GitHub shows for the run
    if summary:
        with open(summary, "a", encoding="utf-8") as f:
            if problems:
                f.write(f"## {len(problems)} problem(s) found\n\n")
                f.write("".join(f"- {p.splitlines()[0]}\n" for p in problems))
                f.write("\nOpen the **Check the dashboard** step in the log for the full text.\n")
            else:
                f.write("## All checks passed\n\nPython syntax, missing files, the export copy, "
                        "every tab in the browser and the installable app are fine.\n")
    if problems:
        print(f"{len(problems)} problem(s) found:")
        for p in problems:
            print("  " + p)
        sys.exit(1)
    print("All checks passed.")


if __name__ == "__main__":
    main()
