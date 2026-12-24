"""Things taken off the site on request, so that a new sync does not bring them back."""

# The "Pathology Quick Revision" series (flowers and microscope thumbnail)
REMOVED_VIDEOS: set[str] = {
    "MMMXUZcE1Jg",  # Kidney
    "6p8P_G8sn-M",  # Liver
    "oRHqkdNno6Y",  # GIT
    "gUisr0qzHp0",  # Respiratory
    "_ecrrX3qkjM",  # Genitourinary
    "SGm_q4JOh6w",  # Breast
    "l9PlxAU0CQI",  # Female (Gynecologic)
}

REMOVED_IDS: set[str] = {f"yt-{video}" for video in REMOVED_VIDEOS} | {
    "doc-generalpatheman-1279",  # Kidney gu (PDF)
}


def clean(items: list[dict]) -> list[dict]:
    """Drop removed items, and removed videos inside the playlists that stay."""
    kept = [it for it in items if it["id"] not in REMOVED_IDS]
    for it in kept:
        if it.get("playlist_videos"):
            it["playlist_videos"] = [v for v in it["playlist_videos"] if v["video_id"] not in REMOVED_VIDEOS]
    return kept
