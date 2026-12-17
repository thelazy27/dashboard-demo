"""
make_demo_site.py  -  builds the public demo (and template copy) for GitHub Pages.

    py make_demo_site.py https://github.com/YOUR-NAME/YOUR-DEMO-REPO.git

What it does, step by step:
  1. Clones that (empty) public repository into the folder demo_site/ the first time.
     Later runs reuse demo_site/.
  2. Copies the dashboard's files into it. Only files that Git tracks here are copied, so
     your private, git-ignored files (portfolio.json, refresh_helper_config.js,
     anthropic_key.txt, data.js, news.js, insights/, backups) can never end up in the demo.
     CLAUDE.md and .claude/ are left out too. Your Git history is not copied.
  3. Adds index.html (opens dashboard.html) and .nojekyll (tells GitHub Pages to serve
     the files as they are).
  4. Makes a commit in demo_site/ and asks before pushing it. The commit is made as
     "Dashboard demo", so your own name and email do not show in the public repository.
     If something goes wrong, run the same command again: it carries on from demo_site/.

On *.github.io the dashboard starts in demo mode by itself (see js/demo.js): it shows
made-up holdings and saves nothing outside the visitor's browser.
"""
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "demo_site"
SKIP = ("CLAUDE.md", ".claude/")
INDEX = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Stock, fund &amp; ETF dashboard (demo)</title>
  <meta http-equiv="refresh" content="0; url=dashboard.html" />
</head>
<body>
  <p><a href="dashboard.html">Open the dashboard demo</a></p>
</body>
</html>
"""


# Git for Windows is not always on PATH.
GIT = shutil.which("git") or r"C:\Program Files\Git\cmd\git.exe"


# The demo repository is public, so its commits use this name instead of your own name and email.
DEMO_AUTHOR = ["-c", "user.name=Dashboard demo", "-c", "user.email=dashboard-demo@example.com"]


def git(*args, cwd=ROOT):
    done = subprocess.run([GIT, *args], cwd=cwd, capture_output=True, text=True)
    if done.returncode != 0:
        sys.exit(f"Git stopped at: git {' '.join(args)}\n{(done.stderr or done.stdout).strip()}\n"
                 "Nothing was pushed. Fix the problem above and run the same command again.")
    return done.stdout


def main():
    if not (OUT / ".git").exists():
        if len(sys.argv) < 2:
            sys.exit("Give the address of your public demo repository, for example:\n"
                     "  py make_demo_site.py https://github.com/YOUR-NAME/YOUR-DEMO-REPO.git")
        print("Cloning", sys.argv[1], "into demo_site/ ...")
        subprocess.run([GIT, "clone", sys.argv[1], str(OUT)], check=True)

    # The export copy must be up to date, as in a normal start.
    subprocess.run([sys.executable, str(ROOT / "build_export_source.py")], check=True)

    files = [f for f in git("ls-files", "-z").split("\0") if f and not f.startswith(SKIP)]
    # Start from an empty folder (keeping its .git), so files removed here disappear there too.
    for item in OUT.iterdir():
        if item.name != ".git":
            shutil.rmtree(item) if item.is_dir() else item.unlink()
    for f in files:
        src, dst = ROOT / f, OUT / f
        if src.is_file():
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)
    (OUT / "index.html").write_text(INDEX, encoding="utf-8")
    (OUT / ".nojekyll").write_text("", encoding="utf-8")
    print(f"Copied {len(files)} files to demo_site/.")

    git("add", "-A", cwd=OUT)
    if not git("status", "--porcelain", cwd=OUT).strip():
        print("Nothing changed since the last demo. Done.")
        return
    version = git("rev-parse", "--short", "HEAD").strip()
    git(*DEMO_AUTHOR, "commit", "-q", "-m", f"Update demo from version {version}", cwd=OUT)
    git("branch", "-M", "main", cwd=OUT)  # GitHub Pages is set to publish the main branch
    print("Made a commit in demo_site/.")
    if input("Push it to GitHub now? Type y and press Enter: ").strip().lower() == "y":
        subprocess.run([GIT, "push", "-u", "origin", "main"], cwd=OUT, check=True)
        print("Pushed. GitHub Pages shows the new version in a minute or two.")
    else:
        print("Not pushed. To push later: git -C demo_site push -u origin main")


if __name__ == "__main__":
    main()
