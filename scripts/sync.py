#!/usr/bin/env python3
"""
End-to-end sync runner:
  scrape_telegram.py -> enrich_links.py -> build_catalog.py -> verify_catalog.py -> generate_markdown.py
"""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ROOT / "scripts"

STEPS = [
    "scrape_telegram.py",
    "enrich_links.py",
    "build_catalog.py",
    "verify_catalog.py",
    "sync_playlists.py",
    "generate_markdown.py",
]


def main() -> None:
    env = os.environ.copy()
    env["PYTHONUTF8"] = "1"
    for script in STEPS:
        print(f"\n>>> Running {script} ...")
        res = subprocess.run([sys.executable, str(SCRIPTS / script)], env=env)
        if res.returncode != 0:
            print(f"ERROR: {script} exited with code {res.returncode}", file=sys.stderr)
            sys.exit(res.returncode)
    print("\nSync pipeline completed successfully!")


if __name__ == "__main__":
    main()
