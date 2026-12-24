"""Pull every public playlist, with its videos, from Dr. Eman Khaled's YouTube channel.

Writes site/src/data/playlists.json, which feeds the site's Playlists tab.
Standard library only; reads the same public pages a visitor sees.

    python scripts/sync_playlists.py
"""
from __future__ import annotations

import json
import os
import re
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

from removed import REMOVED_VIDEOS

CHANNEL = "https://www.youtube.com/@basicpathologydr.emankhali3617"
OUT = Path(__file__).resolve().parents[1] / "site" / "src" / "data" / "playlists.json"
HEADERS = {
    "User-Agent": "Mozilla/5.0",
    "Accept-Language": "en",
    "Cookie": "SOCS=CAI; CONSENT=YES+1",
}
HIDDEN = {"[Private video]", "[Deleted video]"}

# First match wins. Order matters: a "practical revision" is practical first.
KINDS = [
    ("practical", r"practical|slide|microscop|jars|histo|gross"),
    ("revision", r"revision|crash|exam|quick|rapid|mcq|midterm"),
    ("general", r"general|cvs|208|210|inflamm|repair|neoplasia|accumulation|cell injury|amyloid|tubercul|bacteri|parasit|blood|heart"),
    ("systemic", r"systemic|310|respir|\bgit\b|liver|genit|kidney|urin|female|breast|endocrin|\bcns\b|bone|skin|surgical"),
]
# Titles that name a recent year or batch. Everything listed above the last of them is recent.
RECENT = r"202[5-9]|24-25|2[5-9]/2[6-9]|\b19[89]\b"


def request(url: str, body: dict | None = None) -> str:
    data = json.dumps(body).encode() if body else None
    headers = {**HEADERS, **({"Content-Type": "application/json"} if body else {})}
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, data=data, headers=headers)
            with urllib.request.urlopen(req, timeout=30) as res:
                return res.read().decode("utf-8")
        except OSError:
            if attempt == 3:
                raise
            time.sleep(2**attempt)
    raise AssertionError("unreachable")


def find(node, key: str):
    if isinstance(node, dict):
        if key in node:
            yield node[key]
        for value in node.values():
            yield from find(value, key)
    elif isinstance(node, list):
        for value in node:
            yield from find(value, key)


def pages(url: str):
    """Yield a page's data, then every "load more" batch behind it."""
    # YouTube now and then serves a page without its data; asking again works.
    for attempt in range(5):
        html = request(url)
        match = re.search(r"var ytInitialData = (\{.*?\});</script>", html, re.S)
        if match:
            break
        time.sleep(1 + 2 * attempt)
    else:
        raise RuntimeError(f"No data found on {url}")
    data = json.loads(match.group(1))
    version = re.search(r'"INNERTUBE_CLIENT_VERSION":"([^"]+)"', html)
    context = {"client": {"clientName": "WEB", "clientVersion": version.group(1) if version else "2.20250101.00.00", "hl": "en"}}
    seen: set[str] = set()
    while True:
        yield data
        token = next(
            (c["token"] for item in find(data, "continuationItemRenderer")
             for c in find(item, "continuationCommand") if c["token"] not in seen),
            None,
        )
        if not token:
            return
        seen.add(token)
        data = json.loads(request("https://www.youtube.com/youtubei/v1/browse?prettyPrint=false", {"context": context, "continuation": token}))


def seconds(text: str) -> int:
    total = 0
    for part in text.split(":"):
        total = total * 60 + int(part)
    return total


def text_of(node) -> str:
    if not isinstance(node, dict):
        return ""
    return node.get("simpleText") or node.get("content") or "".join(r.get("text", "") for r in node.get("runs", []))


def channel_playlists() -> list[tuple[str, str]]:
    found: dict[str, str] = {}
    for data in pages(f"{CHANNEL}/playlists?view=1&sort=dd"):
        for item in find(data, "lockupViewModel"):
            if "PLAYLIST" in item.get("contentType", ""):
                found.setdefault(item["contentId"], text_of(item["metadata"]["lockupMetadataViewModel"]["title"]))
        for item in find(data, "gridPlaylistRenderer"):
            found.setdefault(item["playlistId"], text_of(item["title"]))
    return list(found.items())


def playlist_videos(playlist_id: str) -> tuple[list[dict], int, bool]:
    videos: dict[str, dict] = {}
    hidden = 0
    own = False
    for data in pages(f"https://www.youtube.com/playlist?list={playlist_id}"):
        # A channel can also list playlists it saved from someone else
        own = own or CHANNEL.rsplit("/", 1)[1].lower() in json.dumps(data.get("header", {})).lower() or CHANNEL.rsplit("/", 1)[1].lower() in json.dumps(data.get("sidebar", {})).lower()
        for v in find(data, "playlistVideoRenderer"):
            title = text_of(v.get("title", {})).strip()
            if title in HIDDEN:
                hidden += 1
                continue
            videos.setdefault(v["videoId"], {"id": v["videoId"], "title": title, "seconds": int(v.get("lengthSeconds") or 0)})
        for v in find(data, "lockupViewModel"):
            if "VIDEO" not in v.get("contentType", ""):
                continue
            title = text_of(v.get("metadata", {}).get("lockupMetadataViewModel", {}).get("title")).strip()
            if not title or title in HIDDEN:
                hidden += 1
                continue
            clock = next((b["text"] for b in find(v, "thumbnailBadgeViewModel") if re.fullmatch(r"[\d:]+", b.get("text", ""))), "0")
            videos.setdefault(v["contentId"], {"id": v["contentId"], "title": title, "seconds": seconds(clock)})
    return [v for v in videos.values() if v["id"] not in REMOVED_VIDEOS], hidden, own


def main() -> int:
    listed = channel_playlists()
    print(f"{len(listed)} playlists on the channel")
    with ThreadPoolExecutor(4) as pool:
        contents = list(pool.map(lambda p: playlist_videos(p[0]), listed))

    playlists = []
    for (playlist_id, title), (videos, hidden, own) in zip(listed, contents):
        kind = next((k for k, pattern in KINDS if re.search(pattern, title, re.I)), "other")
        print(f"  {len(videos):>3} videos  {kind:<9} {title}" + (f"  ({hidden} private or deleted)" if hidden else "") + ("" if own else "  NOT HERS, skipped"))
        if videos and own:
            playlists.append({"id": playlist_id, "title": re.sub(r"\s+", " ", title).strip(" ."), "kind": kind, "videos": videos})

    last_recent = max((i for i, p in enumerate(playlists) if re.search(RECENT, p["title"])), default=-1)
    for i, playlist in enumerate(playlists):
        playlist["recent"] = i <= last_recent

    old = json.loads(OUT.read_text("utf-8"))["playlists"] if OUT.exists() else []
    if len(playlists) < len(old) * 0.7:
        print(f"Only {len(playlists)} playlists found, {len(old)} saved before. Keeping the saved ones.", file=sys.stderr)
        return 1
    temp = OUT.with_suffix(".tmp")
    temp.write_text(json.dumps({"synced_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "channel": CHANNEL, "playlists": playlists}, ensure_ascii=False, separators=(",", ":")), "utf-8")
    os.replace(temp, OUT)
    total = {v["id"] for p in playlists for v in p["videos"]}
    print(f"Saved {len(playlists)} playlists, {len(total)} different videos to {OUT.name}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
