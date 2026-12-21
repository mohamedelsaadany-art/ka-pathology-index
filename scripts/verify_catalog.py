#!/usr/bin/env python3
"""
Deterministic verification & privacy-safety gate for the Pathology Course Catalog.

Checks:
  1. 100% of unique YouTube video IDs from @generalpatheman and @systmic198 appear in catalog.json
  2. 100% of unique YouTube playlist IDs appear in catalog.json
  3. 100% of PDF/document posts from @generalpatheman and @systmic198 appear in catalog.json
  4. 0 curated items have bare URLs as their title, malformed URLs, or empty required fields
  5. PRIVACY: archive.json does NOT exist
  6. PRIVACY: qa_threads is NOT present in catalog.json
  7. PRIVACY: 0 Egyptian phone numbers appear in catalog.json (Latin or Arabic digits)
  8. PRIVACY: 0 student names appear in any `author` field
"""

from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
CATALOG_PATH = ROOT / "site" / "src" / "data" / "catalog.json"
ARCHIVE_PATH = ROOT / "site" / "src" / "data" / "archive.json"

YT_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
YT_PL_RE = re.compile(r"^[A-Za-z0-9_-]{12,}$")
PHONE_RE = re.compile(r"(?:\+?20[\s-]?)?01[0125](?:[\s-]?\d){8}\b")
AR_DIGIT_MAP = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")

ALLOWED_AUTHORS = {
    "",
    "Dr. Eman Khaled",
    "SYMPHONY OF PINK AND PURPLE💜DR. Eman Khalid,MD",
    "PinkPanthersShow",
}


def extract_yt_vid(url: str) -> str | None:
    try:
        p = urlparse(url)
    except Exception:
        return None
    host = p.netloc.lower().replace("www.", "").replace("m.", "")
    if host == "youtu.be":
        vid = p.path.strip("/").split("/")[0]
        return vid if YT_ID_RE.match(vid) else None
    if host in ("youtube.com", "music.youtube.com", "youtube-nocookie.com"):
        qs = parse_qs(p.query)
        if "v" in qs and YT_ID_RE.match(qs["v"][0]):
            return qs["v"][0]
        parts = [x for x in p.path.split("/") if x]
        if len(parts) >= 2 and parts[0] in ("live", "shorts", "embed", "v") and YT_ID_RE.match(parts[1]):
            return parts[1]
    return None


def extract_yt_pl(url: str) -> str | None:
    try:
        p = urlparse(url)
    except Exception:
        return None
    host = p.netloc.lower().replace("www.", "").replace("m.", "")
    if host in ("youtube.com", "music.youtube.com", "youtu.be", "youtube-nocookie.com"):
        qs = parse_qs(p.query)
        if "list" in qs:
            pl = qs["list"][0].strip()
            if YT_PL_RE.match(pl) and not pl.startswith(("RD", "WL", "LL")):
                return pl
    return None


def is_valid_url(url: str) -> bool:
    return bool(url and re.match(r"^https?://\S+", url.strip()))


def is_bare_url_title(title: str) -> bool:
    return bool(re.match(r"^https?://\S+$", title.strip()))


def main() -> None:
    os.environ.setdefault("PYTHONUTF8", "1")
    gp = json.loads((RAW_DIR / "generalpatheman.json").read_text(encoding="utf-8"))
    sy = json.loads((RAW_DIR / "systmic198.json").read_text(encoding="utf-8"))
    raw_cat_text = CATALOG_PATH.read_text(encoding="utf-8")
    cat = json.loads(raw_cat_text)

    items = []
    for tr in cat["tracks"]:
        for mod in tr["modules"]:
            for sec in mod["sections"]:
                items.extend(sec["items"])

    cat_yt_vids: set[str] = set()
    cat_yt_pls: set[str] = set()
    cat_src_keys: set[str] = set()

    def register_url(u: str) -> None:
        v = extract_yt_vid(u)
        if v:
            cat_yt_vids.add(v)
        pl = extract_yt_pl(u)
        if pl:
            cat_yt_pls.add(pl)

    for it in items:
        cat_src_keys.add(f"{it['source_channel']}/{it['source_id']}")
        for d in it.get("duplicate_ids") or []:
            cat_src_keys.add(f"{it['source_channel']}/{d}")
        register_url(it.get("primary_url", ""))
        register_url(it.get("source_url", ""))
        if it.get("youtube_id"):
            cat_yt_vids.add(it["youtube_id"])
        if it.get("playlist_id"):
            cat_yt_pls.add(it["playlist_id"])
        for pv in it.get("playlist_videos") or []:
            if pv.get("video_id"):
                cat_yt_vids.add(pv["video_id"])
        for rl in it.get("related_links") or []:
            register_url(rl.get("url", ""))
            m = re.search(r"t\.me/([A-Za-z0-9_]+)/(\d+)", rl.get("url", ""))
            if m:
                cat_src_keys.add(f"{m.group(1)}/{int(m.group(2))}")

    exp_yt_vids: set[str] = set()
    exp_yt_pls: set[str] = set()
    exp_docs: set[str] = set()
    for m in gp + sy:
        for lk in m.get("links") or []:
            u = lk.get("url", "")
            v = extract_yt_vid(u)
            if v:
                exp_yt_vids.add(v)
            pl = extract_yt_pl(u)
            if pl:
                exp_yt_pls.add(pl)
        if m.get("document"):
            exp_docs.add(f"{m['channel']}/{m['id']}")

    missing_vids = sorted(exp_yt_vids - cat_yt_vids)
    missing_pls = sorted(exp_yt_pls - cat_yt_pls)
    missing_docs = sorted(exp_docs - cat_src_keys)

    bare_url_titles = [it["id"] for it in items if is_bare_url_title(it.get("title", ""))]
    empty_titles = [it["id"] for it in items if not (it.get("title") or "").strip()]
    bad_urls = [it["id"] for it in items if not is_valid_url(it.get("primary_url", ""))]
    zoom_urls = []
    for it in items:
        for u in [it.get("primary_url", ""), it.get("source_url", "")] + [
            lk.get("url", "") for lk in (it.get("related_links") or [])
        ]:
            if u and "zoom.us" in u.lower():
                zoom_urls.append((it["id"], u))
    missing_req = [
        it["id"]
        for it in items
        if not it.get("track") or not it.get("module") or not it.get("section") or not it.get("type")
    ]

    # Privacy checks
    archive_exists = ARCHIVE_PATH.exists()
    has_qa_key = "qa_threads" in cat
    phone_hits = PHONE_RE.findall(raw_cat_text.translate(AR_DIGIT_MAP))
    bad_authors = sorted({(it.get("author") or "") for it in items if (it.get("author") or "") not in ALLOWED_AUTHORS})

    print("=" * 64)
    print("CATALOG VERIFICATION & PRIVACY REPORT")
    print("=" * 64)
    print(f"Curated items:            {len(items)}")
    print(f"YouTube videos covered:   {len(exp_yt_vids) - len(missing_vids)}/{len(exp_yt_vids)}")
    print(f"YouTube playlists covered:{len(exp_yt_pls) - len(missing_pls)}/{len(exp_yt_pls)}")
    print(f"Document posts covered:   {len(exp_docs) - len(missing_docs)}/{len(exp_docs)}")
    print(f"Bare-URL titles:          {len(bare_url_titles)}")
    print(f"Empty titles:             {len(empty_titles)}")
    print(f"Malformed primary URLs:   {len(bad_urls)}")
    print(f"Missing required fields:  {len(missing_req)}")
    print(f"[LINKS] zoom.us URLs found: {len(zoom_urls)}")
    print(f"[PRIVACY] archive.json absent: {not archive_exists}")
    print(f"[PRIVACY] qa_threads absent:   {not has_qa_key}")
    print(f"[PRIVACY] phone numbers found: {len(phone_hits)}")
    print(f"[PRIVACY] student authors:     {len(bad_authors)}")

    errors = []
    if missing_vids:
        errors.append(f"Missing YouTube video IDs ({len(missing_vids)}): {missing_vids[:10]}")
    if missing_pls:
        errors.append(f"Missing YouTube playlist IDs ({len(missing_pls)}): {missing_pls[:10]}")
    if missing_docs:
        errors.append(f"Missing document posts ({len(missing_docs)}): {missing_docs[:10]}")
    if bare_url_titles:
        errors.append(f"Bare-URL titles ({len(bare_url_titles)}): {bare_url_titles[:10]}")
    if empty_titles:
        errors.append(f"Empty titles ({len(empty_titles)}): {empty_titles[:10]}")
    if bad_urls:
        errors.append(f"Malformed URLs ({len(bad_urls)}): {bad_urls[:10]}")
    if zoom_urls:
        errors.append(f"Expired Zoom URLs found ({len(zoom_urls)}): {zoom_urls[:10]}")
    if missing_req:
        errors.append(f"Missing required fields ({len(missing_req)}): {missing_req[:10]}")
    if archive_exists:
        errors.append("PRIVACY FAIL: site/src/data/archive.json still exists!")
    if has_qa_key:
        errors.append("PRIVACY FAIL: qa_threads is still present in catalog.json!")
    if phone_hits:
        errors.append(f"PRIVACY FAIL: phone number pattern(s) found: {phone_hits[:5]}")
    if bad_authors:
        errors.append(f"PRIVACY FAIL: unexpected author names found: {bad_authors[:10]}")

    if errors:
        print("\nFAILED GATES:")
        for e in errors:
            print(f"  - {e}")
        sys.exit(1)

    print("\nALL VERIFICATION & PRIVACY GATES PASSED 100%!")
    print("=" * 64)


if __name__ == "__main__":
    main()
