"""Paths and settings shared by the backend."""

from __future__ import annotations

import os
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent
DATA_DIR = APP_DIR / "data"
CHARSET_DIR = DATA_DIR / "charsets"
FONT_DIR = APP_DIR / "assets" / "fonts"

LABEL_FONT_REGULAR = FONT_DIR / "NanumGothic-Regular.ttf"
LABEL_FONT_BOLD = FONT_DIR / "NanumGothic-Bold.ttf"

APP_NAME = "My Handwriting Font Studio"
API_VERSION = "0.2.0"

# Origins allowed to call the API from a browser. The Vite dev server and preview server by default.
CORS_ORIGINS = [
    o.strip()
    for o in os.environ.get(
        "HFS_CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173",
    ).split(",")
    if o.strip()
]

# Largest scan accepted by POST /api/scans, in bytes.
MAX_SCAN_BYTES = int(os.environ.get("HFS_MAX_SCAN_BYTES", str(40 * 1024 * 1024)))
