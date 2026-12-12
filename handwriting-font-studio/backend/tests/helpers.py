"""Builds fake filled-in scans from a real template PDF."""

from __future__ import annotations

import io

import cv2
import numpy as np
import pypdfium2 as pdfium
from PIL import Image

DPI = 200


def render_page(pdf: bytes, index: int, dpi: int = DPI) -> np.ndarray:
    doc = pdfium.PdfDocument(pdf)
    pil = doc[index].render(scale=dpi / 72).to_pil().convert("RGB")
    return cv2.cvtColor(np.asarray(pil), cv2.COLOR_RGB2BGR)


def write_in_cells(img: np.ndarray, cells: list[dict], dpi: int = DPI) -> None:
    """Draw a pen stroke shape in the middle of each given cell's writing box."""
    px = dpi / 25.4
    for cell in cells:
        b = cell["box"]
        cx = int((b["xMm"] + b["wMm"] / 2) * px)
        cy = int((b["yMm"] + b["hMm"] / 2) * px)
        r = int(b["wMm"] * 0.28 * px)
        cv2.circle(img, (cx, cy), r, (20, 20, 20), thickness=max(3, int(0.6 * px)))
        cv2.line(img, (cx - r, cy), (cx + r, cy), (20, 20, 20), thickness=max(3, int(0.6 * px)))


def photograph(img: np.ndarray, rotate180: bool = False, sideways: bool = False) -> np.ndarray:
    """Place the page on a grey desk with a perspective tilt, like a phone photo."""
    h, w = img.shape[:2]
    pad = int(0.08 * w)
    canvas_w, canvas_h = w + 2 * pad, h + 2 * pad
    src = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
    dst = np.float32(
        [[pad + 0.02 * w, pad + 0.01 * h], [pad + w - 0.01 * w, pad], [pad + w, pad + h - 0.02 * h], [pad, pad + h]]
    )
    m = cv2.getPerspectiveTransform(src, dst)
    out = cv2.warpPerspective(img, m, (canvas_w, canvas_h), borderValue=(150, 150, 150))
    if rotate180:
        out = cv2.rotate(out, cv2.ROTATE_180)
    if sideways:
        out = cv2.rotate(out, cv2.ROTATE_90_COUNTERCLOCKWISE)
    return out


def to_jpeg(img: np.ndarray, quality: int = 88) -> bytes:
    pil = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))
    buf = io.BytesIO()
    pil.save(buf, "JPEG", quality=quality)
    return buf.getvalue()
