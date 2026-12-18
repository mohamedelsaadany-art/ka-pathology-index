#!/usr/bin/env python3
"""
Inspect the scraped Telegram corpus and enriched YouTube/external metadata
so our curriculum taxonomy reflects the actual Kasr Al-Ainy pathology courses.
"""

from __future__ import annotations

import json
import os
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
OUT_PATH = ROOT / "data" / "analysis_report.txt"


def main() -> None:
    os.environ.setdefault("PYTHONUTF8", "1")
    gp = json.loads((RAW_DIR / "generalpatheman.json").read_text(encoding="utf-8"))
    sy = json.loads((RAW_DIR / "systmic198.json").read_text(encoding="utf-8"))
    refs = json.loads((RAW_DIR / "referenced_telegram.json").read_text(encoding="utf-8"))
    enr = json.loads((RAW_DIR / "enriched_links.json").read_text(encoding="utf-8"))

    lines: list[str] = []
    p = lines.append

    p("=" * 72)
    p("CORPUS ANALYSIS REPORT")
    p("=" * 72)
    p(f"@generalpatheman: {len(gp)} messages")
    p(f"@systmic198:      {len(sy)} messages")
    p(f"Referenced TG:    {len(refs)} resolved posts")
    p(f"YouTube videos:   {len(enr['youtube_videos'])}")
    p(f"YouTube playlists:{len(enr['youtube_playlists'])}")
    p(f"External links:   {len(enr['external_links'])}")

    # 1. Media type breakdown
    p("\n--- @generalpatheman media types ---")
    p(str(dict(Counter(m["media_type"] for m in gp))))
    p("\n--- @systmic198 media types ---")
    p(str(dict(Counter(m["media_type"] for m in sy))))

    # 2. Top authors in @systmic198
    p("\n--- @systmic198 top 20 authors ---")
    for auth, cnt in Counter(m.get("author", "") for m in sy).most_common(20):
        p(f"  {cnt:4d}  {auth!r}")

    # 3. Dr. Eman authors detected
    eman_auths = Counter(m.get("author", "") for m in sy if m.get("is_dr_eman"))
    p("\n--- @systmic198 is_dr_eman=True authors ---")
    for auth, cnt in eman_auths.most_common():
        p(f"  {cnt:4d}  {auth!r}")

    # 4. All YouTube Playlists
    p("\n--- YOUTUBE PLAYLISTS ---")
    for pid, pl in sorted(enr["youtube_playlists"].items()):
        p(f"  [{pid}] ({pl.get('video_count', 0)} vids) {pl.get('title', '')} | by {pl.get('author_name', '')}")
        for v in pl.get("videos", [])[:25]:
            p(f"      #{v['index']:2d} [{v['duration']:>8}] {v['video_id']} | {v['title']}")
        if pl.get("video_count", 0) > 25:
            p(f"      ... ({pl['video_count'] - 25} more)")

    # 5. All YouTube Videos
    p("\n--- ALL YOUTUBE VIDEOS ---")
    for vid, v in sorted(enr["youtube_videos"].items(), key=lambda kv: kv[1].get("title", "")):
        p(f"  [{v.get('duration') or '?':>8}] {vid} | {v.get('author_name','')[:24]:24s} | {v.get('title','')}")

    # 6. Long / Index / Syllabus posts in @generalpatheman (>= 180 chars or >= 3 links)
    p("\n--- @generalpatheman INDEX / LONG POSTS (>=200 chars or >=3 links) ---")
    for m in gp:
        if len(m.get("text", "")) >= 200 or len(m.get("links", [])) >= 3:
            p(f"\n[GP #{m['id']}] {m['date'][:10]} | media={m['media_type']} | links={len(m['links'])}")
            p(m["text"][:1000])

    # 7. All documents in @generalpatheman
    p("\n--- @generalpatheman ALL DOCUMENTS ---")
    for m in gp:
        if m.get("document"):
            cap = m.get("text", "").replace("\n", " ")[:120]
            p(f"  GP #{m['id']:4d} [{m['date'][:10]}] {m['document']['title']} ({m['document']['size']}) | {cap}")

    # 8. All documents in @systmic198
    p("\n--- @systmic198 ALL DOCUMENTS ---")
    for m in sy:
        if m.get("document"):
            cap = m.get("text", "").replace("\n", " ")[:120]
            p(f"  SY #{m['id']:4d} [{m['date'][:10]}] {m.get('author','')} | {m['document']['title']} ({m['document']['size']}) | {cap}")

    # 9. Dr. Eman Khaled non-empty posts in @systmic198
    p("\n--- @systmic198 DR. EMAN SUBSTANTIVE POSTS ---")
    eman_posts = [m for m in sy if m.get("is_dr_eman")]
    for m in eman_posts:
        if m.get("text") or m.get("document") or m["media_type"] in ("video", "voice", "audio", "photo", "poll"):
            r_info = f" ->reply #{m['reply_to']['id']}({m['reply_to']['snippet'][:40]})" if m.get("reply_to") else ""
            txt = m.get("text", "").replace("\n", " ")[:220]
            doc = f" DOC={m['document']['title']}" if m.get("document") else ""
            p(f"  SY #{m['id']:4d} [{m['date'][:10]}] [{m['media_type']:6s}]{doc}{r_info} | {txt}")

    # 10. Referenced sister-channel posts
    p("\n--- REFERENCED SISTER TELEGRAM POSTS ---")
    for k, r in sorted(refs.items()):
        doc = f" DOC={r['document']['title']} ({r['document']['size']})" if r.get("document") else ""
        txt = r.get("text", "").replace("\n", " ")[:160]
        p(f"  {k:22s} [{r.get('date','')[:10]}] [{r.get('media_type','')}]{doc} | {txt}")

    # 11. Other external links
    p("\n--- OTHER EXTERNAL LINKS ---")
    for u, e in sorted(enr["external_links"].items()):
        p(f"  [{e.get('platform','?'):13s}] {e.get('title','')[:60]:60s} | {u}")

    # 12. Year/month distribution in @generalpatheman
    p("\n--- @generalpatheman YEAR-MONTH DISTRIBUTION ---")
    ym = Counter(m["date"][:7] for m in gp if m.get("date"))
    for k, v in sorted(ym.items()):
        p(f"  {k}: {v:3d}")

    OUT_PATH.write_text("\n".join(lines), encoding="utf-8")
    print(f"Wrote {len(lines)} lines to {OUT_PATH}")


if __name__ == "__main__":
    main()
