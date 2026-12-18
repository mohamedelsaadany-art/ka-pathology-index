#!/usr/bin/env python3
"""
Build site/ and publish site/dist (with .nojekyll) to the `gh-pages` branch
for instant GitHub Pages deployment without needing `workflow` OAuth scope.
"""

from __future__ import annotations

import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE_DIR = ROOT / "site"
DIST_DIR = SITE_DIR / "dist"


def run(cmd: list[str], cwd: Path = ROOT) -> None:
    print("+", " ".join(cmd))
    res = subprocess.run(cmd, cwd=str(cwd))
    if res.returncode != 0:
        sys.exit(res.returncode)


def main() -> None:
    # 1. Build fresh dist/
    npm = "npm.cmd" if sys.platform == "win32" else "npm"
    run([npm, "run", "build"], cwd=SITE_DIR)

    if not (DIST_DIR / "index.html").exists():
        print("ERROR: site/dist/index.html not found!", file=sys.stderr)
        sys.exit(1)

    # 2. Fetch remote origin URL
    remote_url = subprocess.check_output(
        ["git", "remote", "get-url", "origin"], cwd=str(ROOT), text=True
    ).strip()

    # 3. Copy dist into a clean temporary directory, create orphan gh-pages commit, force-push
    with tempfile.TemporaryDirectory(prefix="ka_gh_pages_") as tmp:
        tmp_path = Path(tmp)
        for item in DIST_DIR.iterdir():
            dest = tmp_path / item.name
            if item.is_dir():
                shutil.copytree(item, dest)
            else:
                shutil.copy2(item, dest)
        (tmp_path / ".nojekyll").write_text("", encoding="utf-8")

        run(["git", "init", "-b", "gh-pages"], cwd=tmp_path)
        run(["git", "config", "user.name", "mohamedelsaadany-art"], cwd=tmp_path)
        run(["git", "config", "user.email", "mohammad.al.saadany818@gmail.com"], cwd=tmp_path)
        run(["git", "add", "-A"], cwd=tmp_path)
        run(["git", "commit", "-m", "Deploy phone-first Pathology Index to GitHub Pages"], cwd=tmp_path)
        run(["git", "remote", "add", "origin", remote_url], cwd=tmp_path)
        run(["git", "push", "--force", "origin", "gh-pages"], cwd=tmp_path)

    print("\nDeployed site/dist successfully to origin/gh-pages!")


if __name__ == "__main__":
    main()
