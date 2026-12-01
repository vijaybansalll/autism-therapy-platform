"""Formatting and avatar helper utilities matching `src/shared/utils/*`."""

from __future__ import annotations

import math
import re
from urllib.parse import quote

AVATAR_PALETTES = (
    ("#e0e7ff", "#3730a3"),
    ("#d1fae5", "#065f46"),
    ("#ede9fe", "#5b21b6"),
    ("#fef3c7", "#92400e"),
    ("#ffe4e6", "#9f1239"),
)


def format_timestamp(seconds: float) -> str:
    if not isinstance(seconds, (int, float)) or not math.isfinite(seconds) or seconds < 0:
        return "00:00"
    total_seconds = int(math.floor(seconds))
    hrs = total_seconds // 3600
    mins = (total_seconds % 3600) // 60
    secs = total_seconds % 60
    if hrs > 0:
        return f"{hrs}:{mins:02d}:{secs:02d}"
    return f"{mins:02d}:{secs:02d}"


def escape_xml(value: str) -> str:
    return (
        value.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
        .replace("'", "&#39;")
    )


def get_initials(name: str, fallback: str = "U") -> str:
    parts = [part for part in name.strip().split() if part]
    if not parts:
        return fallback
    if len(parts) == 1:
        return parts[0][:2].upper()
    return f"{parts[0][0]}{parts[-1][0]}".upper()


def title_from_file_name(file_name: str) -> str:
    without_ext = re.sub(r"\.[^/.]+$", "", file_name)
    spaced = re.sub(r"[_-]+", " ", without_ext)
    return re.sub(r"\s+", " ", spaced).strip()


def build_avatar_data_url(name: str, index_hint: int = 0) -> str:
    initials = escape_xml(get_initials(name))
    total = sum(ord(ch) for ch in name) + index_hint
    bg, fg = AVATAR_PALETTES[abs(total % len(AVATAR_PALETTES))]
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80">'
        f'<rect width="80" height="80" rx="40" fill="{bg}"/>'
        f'<circle cx="40" cy="30" r="13" fill="{fg}" opacity="0.16"/>'
        f'<path d="M18 68c4-13 13-19 22-19s18 6 22 19" fill="{fg}" opacity="0.16"/>'
        f'<text x="40" y="45" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" '
        f'font-size="22" font-weight="700" fill="{fg}">{initials}</text></svg>'
    )
    return f"data:image/svg+xml;utf8,{quote(svg, safe='')}"
