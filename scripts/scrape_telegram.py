#!/usr/bin/env python3
"""
Complete public Telegram scraper for:
  - @generalpatheman (via https://t.me/s/generalpatheman pagination)
  - @systmic198      (via https://t.me/systmic198/<id>?embed=1 sequential scan)
  - Referenced sister-channel posts (e.g. @emanbook, @pathrecord, etc.)

Outputs:
  data/raw/generalpatheman.json
  data/raw/systmic198.json
  data/raw/referenced_telegram.json
"""

from __future__ import annotations

import asyncio
import json
import os
import random
import re
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import aiohttp
from bs4 import BeautifulSoup, Tag

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
RAW_DIR.mkdir(parents=True, exist_ok=True)

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/130.0.0.0 Safari/537.36"
)

URL_RE = re.compile(r"https?://[^\s<>\"'()\[\]{}]+", re.IGNORECASE)
TG_POST_RE = re.compile(
    r"https?://(?:t\.me|telegram\.me)/(?:s/)?([A-Za-z0-9_]+)/(\d+)", re.IGNORECASE
)
CLEAN_TRAIL_RE = re.compile(r"[.,;:!?\)\]]+$")


def normalize_url(url: str) -> str:
    url = url.strip()
    url = CLEAN_TRAIL_RE.sub("", url)
    return url


def clean_text_with_breaks(el: Tag | None) -> str:
    if el is None:
        return ""
    clone = BeautifulSoup(str(el), "lxml")
    for br in clone.find_all("br"):
        br.replace_with("\n")
    text = clone.get_text()
    # Normalize weird whitespace per line while preserving newlines
    lines = [re.sub(r"[ \t\u00a0]+", " ", ln).strip() for ln in text.splitlines()]
    # Collapse 3+ blank lines to 2
    cleaned: list[str] = []
    blank_run = 0
    for ln in lines:
        if ln == "":
            blank_run += 1
            if blank_run <= 1:
                cleaned.append("")
        else:
            blank_run = 0
            cleaned.append(ln)
    return "\n".join(cleaned).strip()


def extract_links(msg_el: Tag, text: str) -> list[dict[str, str]]:
    seen: set[str] = set()
    links: list[dict[str, str]] = []

    text_el = msg_el.select_one(".tgme_widget_message_text")
    link_preview = msg_el.select_one("a.tgme_widget_message_link_preview")

    containers: list[Tag] = []
    if text_el is not None:
        containers.append(text_el)
    if link_preview is not None:
        containers.append(link_preview)

    # Extract <a> tags from message text (and preview card)
    for c in containers:
        if c.name == "a" and c.get("href"):
            anchors = [c]
        else:
            anchors = c.find_all("a", href=True)
        for a in anchors:
            href = normalize_url(str(a.get("href", "")))
            if not href or href.startswith("#") or href.startswith("?"):
                continue
            # Skip internal telegram hashtag/mention links that aren't urls
            if href.startswith("tg://"):
                continue
            if "t.me/" in href and "/s/" in href:
                pass
            label = re.sub(r"\s+", " ", a.get_text(" ", strip=True)).strip()
            # Filter out bare channel self-date or emoji-only junk when it's not link_preview
            if href not in seen:
                seen.add(href)
                links.append({"url": href, "label": label[:240]})

    # Also extract bare URLs from text
    for m in URL_RE.findall(text):
        u = normalize_url(m)
        if u and u not in seen:
            seen.add(u)
            links.append({"url": u, "label": ""})

    return links


def parse_message_node(node: Tag, default_channel: str) -> dict[str, Any] | None:
    data_post = node.get("data-post", "")
    if not data_post or "/" not in data_post:
        return None
    channel, id_str = data_post.split("/", 1)
    try:
        msg_id = int(id_str)
    except ValueError:
        return None

    # Error / deleted post
    if node.select_one(".tgme_widget_message_error"):
        return None

    # Date
    time_el = node.select_one("time[datetime]")
    date_iso = str(time_el["datetime"]) if time_el and time_el.get("datetime") else ""

    # Author
    author = ""
    author_el = node.select_one(".tgme_widget_message_author_name")
    if author_el:
        author = re.sub(r"\s+", " ", author_el.get_text(" ", strip=True)).replace("\u00a0", " ").strip()
    if not author:
        author_wrap = node.select_one(".tgme_widget_message_author")
        if author_wrap:
            raw_auth = re.sub(r"\s+", " ", author_wrap.get_text(" ", strip=True)).replace("\u00a0", " ").strip()
            author = raw_auth

    # Clean " in <Group Name>" suffix for supergroups
    raw_author = author
    if " in " in author and default_channel.lower() == "systmic198":
        author = author.split(" in ", 1)[0].strip()

    is_dr_eman = False
    auth_low = author.lower()
    if default_channel.lower() == "generalpatheman":
        is_dr_eman = True
    elif any(k in auth_low for k in ("eman khaled", "eman khalid", "إيمان خالد", "ايمان خالد")):
        is_dr_eman = True
    elif auth_low in ("eman", "dr eman", "dr. eman", "systemic pathology, eman khaled, 198"):
        is_dr_eman = True
    elif "eman" in auth_low and not any(x in auth_low for x in ("emank", "iman", "yeman", "soleman", "soliman", "suleiman")):
        # Check carefully — could be a student named Eman; we'll record raw_author too
        is_dr_eman = True

    # Forwarded from
    fwd_from = ""
    fwd_url = ""
    fwd_el = node.select_one(".tgme_widget_message_forwarded_from_name")
    if fwd_el:
        fwd_from = re.sub(r"\s+", " ", fwd_el.get_text(" ", strip=True)).strip()
        if fwd_el.name == "a" and fwd_el.get("href"):
            fwd_url = str(fwd_el.get("href"))

    # Reply to
    reply_to: dict[str, Any] | None = None
    reply_el = node.select_one("a.tgme_widget_message_reply")
    if reply_el and reply_el.get("href"):
        r_href = str(reply_el.get("href"))
        r_text_el = reply_el.select_one(".tgme_widget_message_metatext") or reply_el.select_one(
            ".tgme_widget_message_text"
        )
        r_auth_el = reply_el.select_one(".tgme_widget_message_author_name")
        r_id = None
        m = TG_POST_RE.search(r_href)
        if m:
            r_id = int(m.group(2))
            r_ch = m.group(1)
        else:
            r_ch = channel
        reply_to = {
            "url": r_href,
            "channel": r_ch,
            "id": r_id,
            "author": r_auth_el.get_text(" ", strip=True) if r_auth_el else "",
            "snippet": re.sub(r"\s+", " ", r_text_el.get_text(" ", strip=True))[:200] if r_text_el else "",
        }

    # Text (prefer message_text that is NOT inside reply block)
    text_el = None
    for cand in node.select(".tgme_widget_message_text"):
        if cand.find_parent(class_="tgme_widget_message_reply") is None:
            text_el = cand
            break
    text = clean_text_with_breaks(text_el)

    # Link preview metadata (useful for YouTube title/desc fallback)
    link_preview_data: dict[str, str] | None = None
    lp = node.select_one("a.tgme_widget_message_link_preview")
    if lp:
        lp_title = lp.select_one(".link_preview_title")
        lp_desc = lp.select_one(".link_preview_description")
        lp_site = lp.select_one(".link_preview_site_name")
        link_preview_data = {
            "url": normalize_url(str(lp.get("href", ""))),
            "site": lp_site.get_text(" ", strip=True) if lp_site else "",
            "title": lp_title.get_text(" ", strip=True) if lp_title else "",
            "description": lp_desc.get_text(" ", strip=True)[:300] if lp_desc else "",
        }

    # Media detection
    document: dict[str, str] | None = None
    doc_title_el = node.select_one(".tgme_widget_message_document_title")
    doc_extra_el = node.select_one(".tgme_widget_message_document_extra")
    if doc_title_el:
        document = {
            "title": doc_title_el.get_text(" ", strip=True),
            "size": doc_extra_el.get_text(" ", strip=True) if doc_extra_el else "",
        }

    voice_duration = ""
    voice_url = ""
    voice_el = node.select_one(".tgme_widget_message_voice_duration")
    if voice_el:
        voice_duration = voice_el.get_text(" ", strip=True)
    audio_tag = node.select_one("audio")
    if audio_tag and audio_tag.get("src"):
        voice_url = str(audio_tag["src"])

    video_duration = ""
    vid_dur_el = node.select_one(".message_video_duration")
    if vid_dur_el:
        video_duration = vid_dur_el.get_text(" ", strip=True)

    photo_wraps = node.select(".tgme_widget_message_photo_wrap")
    photo_count = len(photo_wraps)

    poll_data: dict[str, Any] | None = None
    poll_el = node.select_one(".tgme_widget_message_poll")
    if poll_el:
        q_el = poll_el.select_one(".tgme_widget_message_poll_question")
        opts = [
            re.sub(r"\s+", " ", o.get_text(" ", strip=True))
            for o in poll_el.select(".tgme_widget_message_poll_option_text")
        ]
        poll_data = {
            "question": q_el.get_text(" ", strip=True) if q_el else "",
            "options": opts,
        }

    # Determine primary media_type
    is_service = "service_message" in (node.get("class") or [])
    has_video = bool(
        node.select_one(".tgme_widget_message_video_wrap")
        or node.select_one(".tgme_widget_message_video_player")
        or node.select_one(".tgme_widget_message_roundvideo_player")
        or vid_dur_el
    )
    has_audio_file = bool(node.select_one(".tgme_widget_message_audio_wrap"))
    has_voice = bool(node.select_one(".tgme_widget_message_voice_wrap") or voice_duration)
    has_sticker = bool(node.select_one(".tgme_widget_message_sticker_wrap"))

    if is_service:
        media_type = "service"
    elif document:
        media_type = "document"
    elif poll_data:
        media_type = "poll"
    elif has_voice:
        media_type = "voice"
    elif has_audio_file:
        media_type = "audio"
    elif has_video:
        media_type = "video"
    elif photo_count > 0:
        media_type = "photo"
    elif has_sticker:
        media_type = "sticker"
    else:
        media_type = "text"

    # Views
    views = ""
    views_el = node.select_one(".tgme_widget_message_views")
    if views_el:
        views = views_el.get_text(" ", strip=True)

    # Check unsupported media warning (common for large Telegram files/videos)
    media_not_supported = bool(node.select_one(".message_media_not_supported_label"))
    if media_not_supported and media_type == "text":
        ns_text = node.select_one(".message_media_not_supported_label").get_text(" ", strip=True)
        if "video" in ns_text.lower():
            media_type = "video"
        elif "file" in ns_text.lower() or "document" in ns_text.lower():
            media_type = "document"
        elif "media" in ns_text.lower():
            media_type = "media_restricted"

    # Links
    links = extract_links(node, text)

    return {
        "id": msg_id,
        "channel": channel,
        "url": f"https://t.me/{channel}/{msg_id}",
        "date": date_iso,
        "author": author,
        "raw_author": raw_author,
        "is_dr_eman": is_dr_eman,
        "forwarded_from": fwd_from,
        "forwarded_url": fwd_url,
        "reply_to": reply_to,
        "media_type": media_type,
        "text": text,
        "links": links,
        "link_preview": link_preview_data,
        "document": document,
        "voice_duration": voice_duration,
        "video_duration": video_duration,
        "photo_count": photo_count,
        "poll": poll_data,
        "views": views,
        "has_audio_preview": bool(voice_url),
        "media_not_supported": media_not_supported,
    }


async def fetch_html(
    session: aiohttp.ClientSession,
    url: str,
    retries: int = 4,
    timeout_s: int = 20,
) -> str | None:
    headers = {"User-Agent": USER_AGENT, "Accept-Language": "en-US,en;q=0.9,ar;q=0.8"}
    for attempt in range(retries):
        try:
            async with session.get(
                url, headers=headers, timeout=aiohttp.ClientTimeout(total=timeout_s)
            ) as resp:
                if resp.status == 200:
                    return await resp.text(encoding="utf-8", errors="ignore")
                if resp.status in (429, 500, 502, 503, 504):
                    wait = (1.5 ** attempt) + random.uniform(0.3, 1.0)
                    await asyncio.sleep(wait)
                    continue
                if resp.status == 404:
                    return None
                return await resp.text(encoding="utf-8", errors="ignore")
        except (aiohttp.ClientError, asyncio.TimeoutError):
            wait = (1.6 ** attempt) + random.uniform(0.2, 0.8)
            await asyncio.sleep(wait)
    return None


async def scrape_generalpatheman(session: aiohttp.ClientSession) -> list[dict[str, Any]]:
    print("\n[1/3] Scraping @generalpatheman via public web preview...")
    messages: dict[int, dict[str, Any]] = {}
    before: int | None = None
    page = 0
    seen_before: set[int] = set()
    stale_pages = 0

    while True:
        page += 1
        url = "https://t.me/s/generalpatheman"
        if before is not None:
            url += f"?before={before}"
        html_text = await fetch_html(session, url, retries=5, timeout_s=25)
        if not html_text:
            print(f"  WARN: empty response at page {page} (before={before}), stopping.")
            break

        soup = BeautifulSoup(html_text, "lxml")
        nodes = soup.select("div.tgme_widget_message[data-post]")
        if not nodes:
            print(f"  No message nodes at page {page} (before={before}), reached start.")
            break

        page_ids: list[int] = []
        new_count = 0
        for node in nodes:
            msg = parse_message_node(node, "generalpatheman")
            if msg is None:
                continue
            page_ids.append(msg["id"])
            if msg["id"] not in messages:
                messages[msg["id"]] = msg
                new_count += 1

        if not page_ids:
            break

        oldest = min(page_ids)
        if page % 10 == 0 or page == 1 or new_count == 0:
            print(
                f"  page {page:3d}: oldest=#{oldest:4d}, new={new_count:2d}, total={len(messages):4d}"
            )

        if new_count == 0:
            stale_pages += 1
            if stale_pages >= 2:
                print("  Reached beginning of channel (no new messages).")
                break
        else:
            stale_pages = 0

        # Check if an older link exists
        prev_link = soup.select_one("a.tme_messages_more[data-before]") or soup.select_one(
            "link[rel='prev']"
        )
        next_before = oldest
        if prev_link and prev_link.get("data-before"):
            try:
                next_before = min(oldest, int(prev_link["data-before"]))
            except ValueError:
                pass

        if next_before <= 1 or next_before in seen_before:
            # Try one explicit check?before=oldest if oldest > 1 and not yet tried
            if oldest > 1 and oldest not in seen_before:
                next_before = oldest
            else:
                print(f"  Finished pagination at oldest=#{oldest}.")
                break

        seen_before.add(next_before)
        before = next_before
        await asyncio.sleep(0.18 + random.uniform(0.0, 0.12))

    ordered = [messages[k] for k in sorted(messages)]
    print(
        f"  DONE @generalpatheman: {len(ordered)} messages "
        f"(id range: {ordered[0]['id']}..{ordered[-1]['id']})"
        if ordered
        else "  DONE @generalpatheman: 0 messages!"
    )
    return ordered


async def fetch_embed_post(
    session: aiohttp.ClientSession,
    sem: asyncio.Semaphore,
    channel: str,
    msg_id: int,
) -> tuple[int, dict[str, Any] | None, str]:
    url = f"https://t.me/{channel}/{msg_id}?embed=1"
    async with sem:
        html_text = await fetch_html(session, url, retries=4, timeout_s=20)
        if html_text is None:
            return msg_id, None, "failed"
        soup = BeautifulSoup(html_text, "lxml")
        if soup.select_one(".tgme_widget_message_error"):
            return msg_id, None, "not_found"
        node = soup.select_one("div.tgme_widget_message[data-post]")
        if node is None:
            return msg_id, None, "empty"
        parsed = parse_message_node(node, channel)
        if parsed is None:
            return msg_id, None, "not_found"
        return msg_id, parsed, "ok"


async def scrape_systmic198(session: aiohttp.ClientSession) -> tuple[list[dict[str, Any]], int]:
    print("\n[2/3] Scraping @systmic198 via ?embed=1 sequential scan...")
    ckpt_path = RAW_DIR / "systmic198.checkpoint.json"
    messages: dict[int, dict[str, Any]] = {}
    scanned_status: dict[int, str] = {}

    if ckpt_path.exists():
        try:
            ckpt = json.loads(ckpt_path.read_text(encoding="utf-8"))
            for m in ckpt.get("messages", []):
                messages[int(m["id"])] = m
                scanned_status[int(m["id"])] = "ok"
            for nf_id in ckpt.get("not_found", []):
                scanned_status[int(nf_id)] = "not_found"
            print(f"  Resumed checkpoint: {len(messages)} messages, {len(scanned_status)} scanned IDs")
        except Exception as e:
            print(f"  WARN: could not read checkpoint: {e}")

    sem = asyncio.Semaphore(10)
    batch_size = 100
    cur = 1
    consecutive_not_found = 0
    failed_count = 0
    max_consecutive_nf = 65

    def save_ckpt() -> None:
        nf_ids = sorted(k for k, v in scanned_status.items() if v == "not_found")
        ckpt_data = {
            "messages": [messages[k] for k in sorted(messages)],
            "not_found": nf_ids,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }
        ckpt_path.write_text(json.dumps(ckpt_data, ensure_ascii=False), encoding="utf-8")

    while True:
        batch_ids = [i for i in range(cur, cur + batch_size) if i not in scanned_status]
        if batch_ids:
            tasks = [fetch_embed_post(session, sem, "systmic198", i) for i in batch_ids]
            results = await asyncio.gather(*tasks)
            for mid, parsed, status in results:
                if status == "ok" and parsed is not None:
                    messages[mid] = parsed
                    scanned_status[mid] = "ok"
                elif status == "not_found":
                    scanned_status[mid] = "not_found"
                else:
                    scanned_status[mid] = status
                    failed_count += 1

        # Recompute trailing consecutive not_found across current range
        end_id = cur + batch_size - 1
        batch_ok = sum(1 for i in range(cur, end_id + 1) if scanned_status.get(i) == "ok")
        batch_nf = sum(1 for i in range(cur, end_id + 1) if scanned_status.get(i) == "not_found")
        batch_fail = sum(
            1 for i in range(cur, end_id + 1) if scanned_status.get(i) not in ("ok", "not_found")
        )
        print(
            f"  IDs {cur:4d}..{end_id:4d}: ok={batch_ok:3d}, not_found={batch_nf:3d}, "
            f"failed={batch_fail:2d}, total_msgs={len(messages):4d}"
        )

        # Count trailing not_found from end_id backwards
        trailing_nf = 0
        for i in range(end_id, 0, -1):
            st = scanned_status.get(i)
            if st == "not_found":
                trailing_nf += 1
            elif st == "ok":
                break
        consecutive_not_found = trailing_nf

        if end_id % 200 == 0 or consecutive_not_found >= max_consecutive_nf:
            save_ckpt()

        if end_id >= 1980 and consecutive_not_found >= max_consecutive_nf:
            print(f"  Reached end of @systmic198 (trailing not_found={consecutive_not_found}).")
            break
        if end_id >= 5000:
            print("  Safety cap hit at ID 5000.")
            break

        cur += batch_size
        await asyncio.sleep(0.2)

    # Retry any failed IDs once with lower concurrency
    retry_ids = sorted(k for k, v in scanned_status.items() if v not in ("ok", "not_found"))
    if retry_ids:
        print(f"  Retrying {len(retry_ids)} failed IDs with low concurrency...")
        slow_sem = asyncio.Semaphore(4)
        results = await asyncio.gather(
            *[fetch_embed_post(session, slow_sem, "systmic198", i) for i in retry_ids]
        )
        recovered = 0
        still_failed = 0
        for mid, parsed, status in results:
            if status == "ok" and parsed is not None:
                messages[mid] = parsed
                scanned_status[mid] = "ok"
                recovered += 1
            elif status == "not_found":
                scanned_status[mid] = "not_found"
            else:
                still_failed += 1
        failed_count = still_failed
        print(f"  Retry complete: recovered={recovered}, still_failed={still_failed}")

    save_ckpt()
    ordered = [messages[k] for k in sorted(messages)]
    print(
        f"  DONE @systmic198: {len(ordered)} messages "
        f"(id range: {ordered[0]['id']}..{ordered[-1]['id']}, failed={failed_count})"
        if ordered
        else "  DONE @systmic198: 0 messages!"
    )
    return ordered, failed_count


async def resolve_referenced_telegram(
    session: aiohttp.ClientSession,
    gp_msgs: list[dict[str, Any]],
    sy_msgs: list[dict[str, Any]],
) -> dict[str, dict[str, Any]]:
    print("\n[3/3] Resolving referenced sister-channel Telegram posts...")
    refs: set[tuple[str, int]] = set()
    for msg in gp_msgs + sy_msgs:
        for lk in msg.get("links", []):
            m = TG_POST_RE.search(lk.get("url", ""))
            if m:
                ch = m.group(1)
                pid = int(m.group(2))
                if ch.lower() not in ("generalpatheman", "systmic198", "c", "joinchat", "addstickers"):
                    refs.add((ch, pid))

    print(f"  Found {len(refs)} unique external Telegram post links to resolve.")
    sem = asyncio.Semaphore(8)

    async def resolve_one(ch: str, pid: int) -> tuple[str, dict[str, Any] | None]:
        key = f"{ch}/{pid}"
        _, parsed, status = await fetch_embed_post(session, sem, ch, pid)
        if status == "ok" and parsed is not None:
            return key, parsed
        return key, None

    results = await asyncio.gather(*[resolve_one(ch, pid) for ch, pid in sorted(refs)])
    resolved: dict[str, dict[str, Any]] = {}
    for key, data in results:
        if data is not None:
            resolved[key] = data

    print(f"  Resolved {len(resolved)}/{len(refs)} referenced sister-channel posts.")
    return resolved


def print_summary(
    gp: list[dict[str, Any]],
    sy: list[dict[str, Any]],
    refs: dict[str, dict[str, Any]],
    sy_failed: int,
) -> None:
    print("\n" + "=" * 60)
    print("SCRAPE SUMMARY")
    print("=" * 60)
    for label, msgs in [("generalpatheman", gp), ("systmic198", sy)]:
        if not msgs:
            print(f"{label}: 0 messages")
            continue
        dates = [m["date"] for m in msgs if m.get("date")]
        mt = Counter(m["media_type"] for m in msgs)
        eman_cnt = sum(1 for m in msgs if m.get("is_dr_eman"))
        yt_urls = set()
        yt_pls = set()
        for m in msgs:
            for lk in m.get("links", []):
                u = lk["url"]
                if "playlist?list=" in u or "&list=" in u or "?list=" in u:
                    yt_pls.add(u)
                if "youtu.be/" in u or "youtube.com/watch" in u or "youtube.com/live" in u:
                    yt_urls.add(u)
        print(f"\n@{label}:")
        print(f"  Messages: {len(msgs)} (IDs {msgs[0]['id']}..{msgs[-1]['id']})")
        print(f"  Date span: {min(dates)[:10] if dates else '?'} -> {max(dates)[:10] if dates else '?'}")
        print(f"  Dr. Eman posts (est.): {eman_cnt}")
        print(f"  Media types: {dict(mt)}")
        print(f"  Raw YouTube video URLs: {len(yt_urls)} | playlist URLs: {len(yt_pls)}")
        if label == "systmic198":
            print(f"  Unresolved failed IDs: {sy_failed}")

    ref_ch = Counter(v["channel"] for v in refs.values())
    print(f"\nReferenced sister posts resolved: {len(refs)} -> {dict(ref_ch)}")
    print("=" * 60)


async def main() -> None:
    os.environ.setdefault("PYTHONUTF8", "1")
    connector = aiohttp.TCPConnector(limit=16, ttl_dns_cache=300)
    async with aiohttp.ClientSession(connector=connector) as session:
        gp = await scrape_generalpatheman(session)
        (RAW_DIR / "generalpatheman.json").write_text(
            json.dumps(gp, ensure_ascii=False, indent=2), encoding="utf-8"
        )

        sy, sy_failed = await scrape_systmic198(session)
        (RAW_DIR / "systmic198.json").write_text(
            json.dumps(sy, ensure_ascii=False, indent=2), encoding="utf-8"
        )

        refs = await resolve_referenced_telegram(session, gp, sy)
        (RAW_DIR / "referenced_telegram.json").write_text(
            json.dumps(refs, ensure_ascii=False, indent=2), encoding="utf-8"
        )

    print_summary(gp, sy, refs, sy_failed)

    # Also remove checkpoint if clean (keep? actually gitignore handles it)
    if sy_failed > max(50, int(0.05 * 2000)):
        print("ERROR: Too many failed IDs in @systmic198!", file=sys.stderr)
        sys.exit(2)


if __name__ == "__main__":
    asyncio.run(main())
