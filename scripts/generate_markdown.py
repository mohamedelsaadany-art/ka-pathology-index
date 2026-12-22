#!/usr/bin/env python3
"""
Generate GitHub-native Markdown indexes from site/src/data/catalog.json:
  - README.md
  - docs/INDEX.md
  - docs/<track_id>.md
(Privacy-safe: NO student Q&A threads or raw message archive.)
"""

from __future__ import annotations

import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CATALOG_PATH = ROOT / "site" / "src" / "data" / "catalog.json"
DOCS_DIR = ROOT / "docs"
DOCS_DIR.mkdir(parents=True, exist_ok=True)

SITE_URL = "https://mohamedelsaadany-art.github.io/ka-pathology-index/"
REPO_URL = "https://github.com/mohamedelsaadany-art/ka-pathology-index"


def esc_md(text: str) -> str:
    return (text or "").replace("|", "\\|").replace("\r", " ").replace("\n", " ").strip()


def write_track_md(tr: dict) -> str:
    fname = f"{tr['id']}.md"
    lines = [
        f"# {tr['title']}",
        "",
        f"{tr['description']}",
        "",
        f"> **Interactive Mobile-First Site:** [{SITE_URL}]({SITE_URL}) · **Back to:** [Full Index](INDEX.md) · [README](../README.md)",
        "",
    ]
    for mod in tr["modules"]:
        lines.append(f"## {mod['title']}")
        lines.append("")
        if mod.get("description"):
            lines.append(f"_{mod['description']}_")
            lines.append("")
        for sec in mod["sections"]:
            if not sec["items"]:
                continue
            lines.append(f"### {sec['title']} ({len(sec['items'])})")
            lines.append("")
            lines.append("| Title & Context | Type | Details | Links |")
            lines.append("| :--- | :--- | :--- | :--- |")
            for it in sec["items"]:
                title = esc_md(it["title"])
                ctx = esc_md(it.get("context_note", ""))
                if len(ctx) > 180:
                    ctx = ctx[:177] + "…"
                cell1 = f"**[{title}]({it['primary_url']})**" + (f"<br><sub>{ctx}</sub>" if ctx else "")
                det_parts = []
                if it.get("duration"):
                    det_parts.append(it["duration"])
                if it.get("file_size"):
                    det_parts.append(it["file_size"])
                if it.get("playlist_videos"):
                    det_parts.append(f"{len(it['playlist_videos'])} vids")
                if it.get("date"):
                    det_parts.append(it["date"][:10])
                det = " · ".join(det_parts)
                links = [f"[Source #{it['source_id']}]({it['source_url']})"]
                for rl in it.get("related_links", [])[:4]:
                    links.append(f"[{esc_md(rl['label'])}]({rl['url']})")
                lines.append(f"| {cell1} | `{it['type']}` | {det} | {' · '.join(links)} |")
            lines.append("")
            for it in sec["items"]:
                pvs = it.get("playlist_videos") or []
                if pvs:
                    lines.append(f"<details><summary>Playlist breakdown: {esc_md(it['title'])} ({len(pvs)} lectures)</summary>")
                    lines.append("")
                    for v in pvs:
                        dur = f" ({v['duration']})" if v.get("duration") else ""
                        lines.append(f"{v['index']}. [{esc_md(v['title'])}]({v['url']}){dur}")
                    lines.append("")
                    lines.append("</details>")
                    lines.append("")

    (DOCS_DIR / fname).write_text("\n".join(lines), encoding="utf-8")
    return fname


def main() -> None:
    os.environ.setdefault("PYTHONUTF8", "1")
    cat = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    st = cat["stats"]

    # Remove old qa-systmic198.md if present
    old_qa = DOCS_DIR / "qa-systmic198.md"
    if old_qa.exists():
        old_qa.unlink()

    track_files: list[tuple[dict, str]] = []
    for tr in cat["tracks"]:
        fname = write_track_md(tr)
        track_files.append((tr, fname))

    # docs/INDEX.md
    idx_lines = [
        "# Dr. Eman Khaled Pathology Index — Master Markdown Index",
        "",
        f"Generated: `{cat['generated_at'][:10]}` · Instructor: **{cat['instructor']}**",
        "",
        "## Sections",
        "",
        "| Track | Modules | Items | Document |",
        "| :--- | ---: | ---: | :--- |",
    ]
    for tr, fname in track_files:
        idx_lines.append(f"| **{tr['title']}** | {len(tr['modules'])} | {tr['item_count']} | [{fname}]({fname}) |")
    idx_lines.append("")
    (DOCS_DIR / "INDEX.md").write_text("\n".join(idx_lines), encoding="utf-8")

    channel = json.loads((ROOT / "site" / "src" / "data" / "playlists.json").read_text(encoding="utf-8"))["playlists"]
    # README.md
    readme = [
        "# Dr. Eman Khaled Pathology Index",
        "",
        "> **One clean, mobile-first link for every lecture, playlist, revision, practical slide, jar, book, whiteboard, and voice note** from [`@generalpatheman`](https://t.me/generalpatheman) and [`@systmic198`](https://t.me/systmic198).",
        "",
        f"### [Open the Interactive Module & Lecture Index Website →]({SITE_URL})",
        "",
        "## At a Glance",
        "",
        "| Resource | Count |",
        "| :--- | ---: |",
        f"| Curated Module & Lecture Links | **{st['total_curated_items']}** |",
        f"| YouTube Lectures (titled + durations) | **{st['total_youtube_videos']}** |",
        f"| YouTube Playlists on the Channel | **{len(channel)}** ({len({v['id'] for p in channel for v in p['videos']})} videos) |",
        f"| Books, Q&A Sheets & PDFs | **{st['total_documents']}** |",
        f"| Practical Slides, Jars & Drills | **{st['total_practical_items']}** |",
        f"| Revisions & Exam Night Videos | **{st['total_revisions']}** |",
        f"| Board Photos | **{st['total_boards']}** |",
        f"| Voice Notes & Audio Records | **{st['total_voice_notes']}** |",
        "",
        "## Browse by Track (Markdown)",
        "",
    ]
    for tr, fname in track_files:
        readme.append(f"- **[{tr['title']}](docs/{fname})** — {tr['item_count']} items · _{tr['description']}_")
    readme += [
        "",
        "## Official Sources",
        "",
    ]
    for s in cat["sources"]:
        readme.append(f"- **[{s['label']}]({s['url']})** (`{s['handle']}`) — {s['description']}")
    readme += [
        "",
        "## Privacy & Content Notes",
        "",
        "- **Educational resources only:** No student chat archives, Q&A threads, student names, or personal phone numbers are published in this site or repository. Raw scrape files (`data/`) are kept strictly local and gitignored.",
        "- All lectures, notes, books, and explanations belong to **Dr. Eman Khaled** (*Symphony of Pink and Purple*).",
        "- Every attached PDF/document includes its exact filename, file size, and a direct link to the Telegram post where students can download it.",
        "",
        "## Updating the Index When New Lectures Are Posted",
        "",
        "```bash",
        "# Requires Python 3.11+ with aiohttp, beautifulsoup4, lxml",
        "python scripts/sync.py",
        "",
        "# Build & publish updates to GitHub Pages (gh-pages branch)",
        "python scripts/deploy_pages.py",
        "```",
        "",
        "An optional GitHub Actions workflow template is included in `docs/github-pages-workflow.yml`.",
        "",
        f"Last synced: `{cat['generated_at'][:10]}` · Repo: [{REPO_URL}]({REPO_URL})",
        "",
    ]
    (ROOT / "README.md").write_text("\n".join(readme), encoding="utf-8")
    print(f"Generated privacy-safe README.md, docs/INDEX.md, and {len(track_files)} track docs")


if __name__ == "__main__":
    main()
