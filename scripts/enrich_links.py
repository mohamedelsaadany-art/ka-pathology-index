#!/usr/bin/env python3
"""
Enrich every external link found in data/raw/*.json:
  - YouTube videos   -> oEmbed (title, author, thumbnail) + watch page (duration, uploadDate, description)
  - YouTube playlists -> ytInitialData JSON (playlist title, author, full ordered video list with durations)
  - External websites -> platform classification + HTML <title>

Output:
  data/raw/enriched_links.json
"""

from __future__ import annotations

import asyncio
import html as html_mod
import json
import os
import random
import re
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

import aiohttp
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/130.0.0.0 Safari/537.36"
)

YT_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
YT_PL_RE = re.compile(r"^[A-Za-z0-9_-]{12,}$")


def extract_yt_video_id(url: str) -> str | None:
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
        if len(parts) >= 2 and parts[0] in ("live", "shorts", "embed", "v"):
            if YT_ID_RE.match(parts[1]):
                return parts[1]
    return None


def extract_yt_playlist_id(url: str) -> str | None:
    try:
        p = urlparse(url)
    except Exception:
        return None
    host = p.netloc.lower().replace("www.", "").replace("m.", "")
    if host in ("youtube.com", "music.youtube.com", "youtu.be", "youtube-nocookie.com"):
        qs = parse_qs(p.query)
        if "list" in qs:
            pl = qs["list"][0].strip()
            # Exclude ephemeral mixes like RD... or WL/LL
            if YT_PL_RE.match(pl) and not pl.startswith(("RD", "WL", "LL")):
                return pl
    return None


def format_duration(seconds: int | str | None) -> str:
    if seconds is None or seconds == "":
        return ""
    try:
        s = int(seconds)
    except (ValueError, TypeError):
        return str(seconds)
    if s <= 0:
        return ""
    h, rem = divmod(s, 3600)
    m, sec = divmod(rem, 60)
    if h:
        return f"{h}:{m:02d}:{sec:02d}"
    return f"{m}:{sec:02d}"


def extract_json_object_after(text: str, marker: str) -> dict[str, Any] | None:
    idx = text.find(marker)
    if idx == -1:
        return None
    brace_start = text.find("{", idx)
    if brace_start == -1:
        return None
    depth = 0
    in_str = False
    esc = False
    for i in range(brace_start, len(text)):
        ch = text[i]
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
        else:
            if ch == '"':
                in_str = True
            elif ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    try:
                        return json.loads(text[brace_start : i + 1])
                    except json.JSONDecodeError:
                        return None
    return None


def walk_find(obj: Any, key: str, out: list[Any]) -> None:
    if isinstance(obj, dict):
        if key in obj:
            out.append(obj[key])
        for v in obj.values():
            walk_find(v, key, out)
    elif isinstance(obj, list):
        for item in obj:
            walk_find(item, key, out)


def text_from_runs(obj: Any) -> str:
    if not obj:
        return ""
    if isinstance(obj, str):
        return obj.strip()
    if isinstance(obj, dict):
        if "simpleText" in obj:
            return str(obj["simpleText"]).strip()
        if "runs" in obj and isinstance(obj["runs"], list):
            return "".join(str(r.get("text", "")) for r in obj["runs"]).strip()
    return ""


async def fetch_text(
    session: aiohttp.ClientSession, url: str, retries: int = 3, timeout_s: int = 20
) -> tuple[int, str]:
    headers = {
        "User-Agent": USER_AGENT,
        "Accept-Language": "en-US,en;q=0.9",
        "Cookie": "CONSENT=YES+cb.20210328-17-p0.en+FX+417",
    }
    for attempt in range(retries):
        try:
            async with session.get(
                url, headers=headers, timeout=aiohttp.ClientTimeout(total=timeout_s)
            ) as resp:
                body = await resp.text(encoding="utf-8", errors="ignore")
                if resp.status in (429, 500, 502, 503, 504):
                    await asyncio.sleep((1.5 ** attempt) + random.uniform(0.2, 0.8))
                    continue
                return resp.status, body
        except (aiohttp.ClientError, asyncio.TimeoutError):
            await asyncio.sleep((1.5 ** attempt) + random.uniform(0.2, 0.8))
    return 0, ""


async def enrich_video(
    session: aiohttp.ClientSession, sem: asyncio.Semaphore, vid: str
) -> tuple[str, dict[str, Any]]:
    async with sem:
        info: dict[str, Any] = {
            "video_id": vid,
            "url": f"https://www.youtube.com/watch?v={vid}",
            "short_url": f"https://youtu.be/{vid}",
            "title": "",
            "author_name": "",
            "thumbnail_url": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg",
            "duration": "",
            "duration_seconds": 0,
            "upload_date": "",
            "description": "",
            "status": "unknown",
        }
        # 1. oEmbed (very fast, authoritative title/author)
        oe_url = f"https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v={vid}&format=json"
        st, body = await fetch_text(session, oe_url, retries=3, timeout_s=15)
        if st == 200 and body:
            try:
                oe = json.loads(body)
                info["title"] = oe.get("title", "").strip()
                info["author_name"] = oe.get("author_name", "").strip()
                if oe.get("thumbnail_url"):
                    info["thumbnail_url"] = oe["thumbnail_url"]
                info["status"] = "ok"
            except json.JSONDecodeError:
                pass
        elif st in (401, 403, 404):
            info["status"] = f"http_{st}"

        # 2. Watch page for duration, uploadDate, description
        st2, html_text = await fetch_text(
            session, f"https://www.youtube.com/watch?v={vid}", retries=2, timeout_s=20
        )
        if st2 == 200 and html_text:
            pr = extract_json_object_after(html_text, "ytInitialPlayerResponse =")
            if pr and isinstance(pr.get("videoDetails"), dict):
                vd = pr["videoDetails"]
                if not info["title"] and vd.get("title"):
                    info["title"] = str(vd["title"]).strip()
                    info["status"] = "ok"
                if not info["author_name"] and vd.get("author"):
                    info["author_name"] = str(vd["author"]).strip()
                ls = vd.get("lengthSeconds")
                if ls:
                    try:
                        info["duration_seconds"] = int(ls)
                        info["duration"] = format_duration(ls)
                    except ValueError:
                        pass
                if vd.get("shortDescription"):
                    info["description"] = str(vd["shortDescription"]).strip()[:600]
            if not info["upload_date"]:
                m_date = re.search(r'"uploadDate"\s*:\s*"([^"]+)"', html_text)
                if m_date:
                    info["upload_date"] = m_date.group(1)
            if not info["duration_seconds"]:
                m_len = re.search(r'"lengthSeconds"\s*:\s*"(\d+)"', html_text)
                if m_len:
                    info["duration_seconds"] = int(m_len.group(1))
                    info["duration"] = format_duration(info["duration_seconds"])
            if not info["title"]:
                m_t = re.search(r'<meta property="og:title" content="([^"]+)"', html_text)
                if m_t:
                    info["title"] = html_mod.unescape(m_t.group(1)).strip()
                    info["status"] = "ok"
            # Detect unavailable videos
            if info["status"] == "unknown" and (
                "Video unavailable" in html_text or "Private video" in html_text
            ):
                info["status"] = "unavailable"

        return vid, info


async def enrich_playlist(
    session: aiohttp.ClientSession, sem: asyncio.Semaphore, pl_id: str
) -> tuple[str, dict[str, Any]]:
    async with sem:
        info: dict[str, Any] = {
            "playlist_id": pl_id,
            "url": f"https://www.youtube.com/playlist?list={pl_id}",
            "title": "",
            "author_name": "",
            "description": "",
            "video_count": 0,
            "videos": [],
            "status": "unknown",
        }
        st, html_text = await fetch_text(
            session, f"https://www.youtube.com/playlist?list={pl_id}", retries=3, timeout_s=25
        )
        if st != 200 or not html_text:
            info["status"] = f"http_{st}"
            return pl_id, info

        data = extract_json_object_after(html_text, "var ytInitialData =")
        if not data:
            data = extract_json_object_after(html_text, "ytInitialData =")

        if data:
            # Metadata
            meta = data.get("metadata", {}).get("playlistMetadataRenderer", {})
            if meta.get("title"):
                info["title"] = str(meta["title"]).strip()
            if meta.get("description"):
                info["description"] = str(meta["description"]).strip()[:600]

            # Author from sidebar
            sidebars: list[Any] = []
            walk_find(data, "videoOwnerRenderer", sidebars)
            for s in sidebars:
                t = text_from_runs(s.get("title"))
                if t:
                    info["author_name"] = t
                    break

            # Videos: support both legacy playlistVideoRenderer and modern lockupViewModel
            renderers: list[Any] = []
            walk_find(data, "playlistVideoRenderer", renderers)
            seen_v: set[str] = set()
            for r in renderers:
                vid = r.get("videoId", "")
                if not vid or vid in seen_v:
                    continue
                seen_v.add(vid)
                title = text_from_runs(r.get("title"))
                dur = text_from_runs(r.get("lengthText"))
                if not dur and r.get("lengthSeconds"):
                    dur = format_duration(r.get("lengthSeconds"))
                dur_s = 0
                if r.get("lengthSeconds"):
                    try:
                        dur_s = int(r["lengthSeconds"])
                    except ValueError:
                        pass
                idx_str = text_from_runs(r.get("index"))
                try:
                    idx = int(idx_str)
                except ValueError:
                    idx = len(info["videos"]) + 1
                info["videos"].append(
                    {
                        "index": idx,
                        "video_id": vid,
                        "title": title,
                        "duration": dur,
                        "duration_seconds": dur_s,
                        "url": f"https://www.youtube.com/watch?v={vid}",
                        "short_url": f"https://youtu.be/{vid}",
                    }
                )

            if not info["videos"]:
                lockups: list[Any] = []
                walk_find(data, "lockupViewModel", lockups)
                for lv in lockups:
                    if not isinstance(lv, dict):
                        continue
                    if lv.get("contentType") != "LOCKUP_CONTENT_TYPE_VIDEO":
                        continue
                    vid = str(lv.get("contentId", "")).strip()
                    if not vid or not YT_ID_RE.match(vid) or vid in seen_v:
                        continue
                    meta_vm = (lv.get("metadata") or {}).get("lockupMetadataViewModel") or {}
                    title = str((meta_vm.get("title") or {}).get("content", "")).strip()
                    if not title:
                        continue
                    # Extract duration from thumbnail overlay badge
                    dur = ""
                    overlays = (
                        (lv.get("contentImage") or {})
                        .get("thumbnailViewModel", {})
                        .get("overlays", [])
                    )
                    for ov in overlays:
                        badges = (
                            (ov.get("thumbnailBottomOverlayViewModel") or {}).get("badges") or []
                        )
                        for bg in badges:
                            txt = str((bg.get("thumbnailBadgeViewModel") or {}).get("text", "")).strip()
                            if re.match(r"^\d+:\d{2}(:\d{2})?$", txt):
                                dur = txt
                                break
                        if dur:
                            break
                    dur_s = 0
                    if dur:
                        parts = [int(x) for x in dur.split(":")]
                        if len(parts) == 2:
                            dur_s = parts[0] * 60 + parts[1]
                        elif len(parts) == 3:
                            dur_s = parts[0] * 3600 + parts[1] * 60 + parts[2]
                    seen_v.add(vid)
                    info["videos"].append(
                        {
                            "index": len(info["videos"]) + 1,
                            "video_id": vid,
                            "title": title,
                            "duration": dur,
                            "duration_seconds": dur_s,
                            "url": f"https://www.youtube.com/watch?v={vid}",
                            "short_url": f"https://youtu.be/{vid}",
                        }
                    )

            info["video_count"] = len(info["videos"])
            if info["title"] or info["videos"]:
                info["status"] = "ok"

        if not info["title"]:
            m_t = re.search(r'<meta property="og:title" content="([^"]+)"', html_text)
            if m_t:
                info["title"] = html_mod.unescape(m_t.group(1)).strip()
                if info["status"] == "unknown":
                    info["status"] = "ok"

        return pl_id, info


def classify_platform(url: str) -> str:
    low = url.lower()
    if "drive.google.com" in low or "docs.google.com/presentation" in low or "docs.google.com/document" in low:
        return "google_drive"
    if "docs.google.com/forms" in low or "forms.gle" in low:
        return "google_forms"
    if any(k in low for k in ("kahoot", "quizizz", "quizlet", "anki", "mcq", "menti.com")):
        return "quiz"
    if "t.me/" in low or "telegram.me/" in low:
        return "telegram"
    if "youtu.be/" in low or "youtube.com/" in low:
        return "youtube"
    if "facebook.com" in low or "fb.watch" in low or "instagram.com" in low:
        return "social"
    if "whatsapp.com" in low or "chat.whatsapp.com" in low:
        return "whatsapp"
    return "external_web"


async def enrich_external(
    session: aiohttp.ClientSession, sem: asyncio.Semaphore, url: str
) -> tuple[str, dict[str, Any]]:
    platform = classify_platform(url)
    info: dict[str, Any] = {"url": url, "platform": platform, "title": "", "status": "skipped"}
    if platform in ("telegram", "youtube", "whatsapp"):
        return url, info
    async with sem:
        st, body = await fetch_text(session, url, retries=2, timeout_s=12)
        info["status"] = f"http_{st}" if st else "error"
        if st == 200 and body:
            try:
                soup = BeautifulSoup(body[:60000], "lxml")
                t = soup.find("title")
                if t and t.get_text():
                    info["title"] = re.sub(r"\s+", " ", t.get_text()).strip()[:200]
                    info["status"] = "ok"
            except Exception:
                pass
        return url, info


async def main() -> None:
    os.environ.setdefault("PYTHONUTF8", "1")
    gp = json.loads((RAW_DIR / "generalpatheman.json").read_text(encoding="utf-8"))
    sy = json.loads((RAW_DIR / "systmic198.json").read_text(encoding="utf-8"))
    refs_path = RAW_DIR / "referenced_telegram.json"
    refs = list(json.loads(refs_path.read_text(encoding="utf-8")).values()) if refs_path.exists() else []

    video_ids: set[str] = set()
    playlist_ids: set[str] = set()
    external_urls: set[str] = set()

    for msg in gp + sy + refs:
        for lk in msg.get("links", []):
            u = lk.get("url", "")
            if not u:
                continue
            vid = extract_yt_video_id(u)
            pl = extract_yt_playlist_id(u)
            if vid:
                video_ids.add(vid)
            if pl:
                playlist_ids.add(pl)
            if not vid and not pl:
                plat = classify_platform(u)
                if plat not in ("telegram", "whatsapp"):
                    external_urls.add(u)

    print(
        f"Discovered: {len(video_ids)} YouTube videos, "
        f"{len(playlist_ids)} YouTube playlists, "
        f"{len(external_urls)} other external URLs."
    )

    connector = aiohttp.TCPConnector(limit=12, ttl_dns_cache=300)
    async with aiohttp.ClientSession(connector=connector) as session:
        sem_yt = asyncio.Semaphore(8)
        sem_ext = asyncio.Semaphore(6)

        print("Enriching YouTube playlists...")
        pl_results = await asyncio.gather(
            *[enrich_playlist(session, sem_yt, pid) for pid in sorted(playlist_ids)]
        )
        playlists = {k: v for k, v in pl_results}

        # Include playlist video IDs in case any aren't already in video_ids? Keep them fast:
        # Playlist videos already have title + duration from playlistVideoRenderer!
        print("Enriching individual YouTube videos...")
        vid_results = await asyncio.gather(
            *[enrich_video(session, sem_yt, vid) for vid in sorted(video_ids)]
        )
        videos = {k: v for k, v in vid_results}

        print("Enriching other external URLs...")
        ext_results = await asyncio.gather(
            *[enrich_external(session, sem_ext, u) for u in sorted(external_urls)]
        )
        externals = {k: v for k, v in ext_results}

    output = {
        "youtube_videos": videos,
        "youtube_playlists": playlists,
        "external_links": externals,
    }
    out_path = RAW_DIR / "enriched_links.json"
    out_path.write_text(json.dumps(output, ensure_ascii=False, indent=2), encoding="utf-8")

    yt_ok = sum(1 for v in videos.values() if v.get("title"))
    yt_dur = sum(1 for v in videos.values() if v.get("duration"))
    pl_ok = sum(1 for p in playlists.values() if p.get("status") == "ok")
    pl_vids = sum(p.get("video_count", 0) for p in playlists.values())
    ext_ok = sum(1 for e in externals.values() if e.get("title"))
    print("\n" + "=" * 60)
    print("ENRICHMENT SUMMARY")
    print("=" * 60)
    print(f"YouTube videos titled: {yt_ok}/{len(videos)} (with duration: {yt_dur})")
    print(f"YouTube playlists expanded: {pl_ok}/{len(playlists)} ({pl_vids} total playlist entries)")
    print(f"Other external URLs titled: {ext_ok}/{len(externals)}")
    print("=" * 60)


if __name__ == "__main__":
    asyncio.run(main())
