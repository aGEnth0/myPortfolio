"""Printable collection templates.

A template is a PDF plus a manifest. The manifest records, in millimetres from the page's top-left
corner, where each glyph's writing box is, so a scan of the filled-in page can be mapped back to
glyph ids. Each page carries:

* four solid black squares in the corners (fiducials) used to straighten the scan,
* a QR code ``HFS1|<templateId>|<page>|<pages>`` that names the template and the page,
* per cell: the glyph id, its Unicode value, the character to write, a writing box with corner
  ticks, light-blue guides (a scan pipeline can drop them by colour) and the cell borders.
"""

from __future__ import annotations

import io
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

from reportlab.graphics import renderPDF
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.lib.colors import Color, black
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

from ..config import APP_NAME, LABEL_FONT_BOLD, LABEL_FONT_REGULAR
from .charsets import POSITION_LABELS, GlyphEntry

LAYOUT_VERSION = 1
QR_PREFIX = "HFS1"


@dataclass(frozen=True)
class Layout:
    page_w: float = 210.0  # A4, mm
    page_h: float = 297.0
    fiducial_size: float = 7.0
    fiducial_inset: float = 8.0  # page edge to the square's outer edge
    qr_size: float = 19.0
    grid_left: float = 18.0
    grid_top: float = 33.0
    cols: int = 6
    rows: int = 7
    cell_w: float = 29.0
    label_h: float = 8.0
    box: float = 24.0  # writing box side (24 mm: roomy for a pen, 42 boxes per A4 page)
    cell_pad: float = 2.5  # space below the box inside the cell

    @property
    def cell_h(self) -> float:
        return self.label_h + self.box + self.cell_pad

    @property
    def per_page(self) -> int:
        return self.cols * self.rows

    def fiducial_centers(self) -> dict[str, tuple[float, float]]:
        c = self.fiducial_inset + self.fiducial_size / 2
        return {
            "TL": (c, c),
            "TR": (self.page_w - c, c),
            "BR": (self.page_w - c, self.page_h - c),
            "BL": (c, self.page_h - c),
        }

    def cell_origin(self, slot: int) -> tuple[float, float]:
        row, col = divmod(slot, self.cols)
        return self.grid_left + col * self.cell_w, self.grid_top + row * self.cell_h

    def box_rect(self, slot: int) -> tuple[float, float, float, float]:
        x, y = self.cell_origin(slot)
        return x + (self.cell_w - self.box) / 2, y + self.label_h, self.box, self.box


LAYOUT = Layout()

INK = Color(0.1, 0.1, 0.1)
SOFT = Color(0.45, 0.45, 0.45)
RULE = Color(0.72, 0.72, 0.72)
GUIDE = Color(0.62, 0.82, 0.94)  # light blue: visible to the writer, easy to drop from a scan

_fonts_registered = False


def _register_fonts() -> None:
    global _fonts_registered
    if _fonts_registered:
        return
    pdfmetrics.registerFont(TTFont("HFS-Regular", str(LABEL_FONT_REGULAR)))
    pdfmetrics.registerFont(TTFont("HFS-Bold", str(LABEL_FONT_BOLD)))
    _fonts_registered = True


def label_font_codepoints() -> set[int]:
    """Code points the label font can draw (used by tests to keep the data printable)."""
    from fontTools.ttLib import TTFont as FTFont

    return set(FTFont(str(LABEL_FONT_REGULAR)).getBestCmap())


def new_template_id() -> str:
    return uuid.uuid4().hex[:12]


def build_manifest(
    glyphs: list[GlyphEntry],
    charset_ids: list[str],
    project_name: str,
    template_id: str | None = None,
    layout: Layout = LAYOUT,
) -> dict[str, Any]:
    if not glyphs:
        raise ValueError("no glyphs to place on a template")
    template_id = template_id or new_template_id()
    pages: list[dict[str, Any]] = []
    for start in range(0, len(glyphs), layout.per_page):
        chunk = glyphs[start : start + layout.per_page]
        cells = []
        for slot, g in enumerate(chunk):
            x, y, w, h = layout.box_rect(slot)
            cells.append(
                {
                    "index": start + slot,
                    "slot": slot,
                    "glyphId": g.glyphId,
                    "unicode": g.unicode,
                    "character": g.character,
                    "box": {"xMm": round(x, 3), "yMm": round(y, 3), "wMm": w, "hMm": h},
                }
            )
        pages.append({"page": len(pages) + 1, "cells": cells})
    return {
        "schemaVersion": 1,
        "layoutVersion": LAYOUT_VERSION,
        "templateId": template_id,
        "createdAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "projectName": project_name,
        "charsetIds": charset_ids,
        "glyphCount": len(glyphs),
        "pageCount": len(pages),
        "page": {
            "widthMm": layout.page_w,
            "heightMm": layout.page_h,
            "fiducialSizeMm": layout.fiducial_size,
            "fiducials": {k: {"xMm": v[0], "yMm": v[1]} for k, v in layout.fiducial_centers().items()},
        },
        "pages": pages,
    }


def qr_payload(template_id: str, page: int, pages: int) -> str:
    return f"{QR_PREFIX}|{template_id}|{page}|{pages}"


def parse_qr_payload(text: str) -> tuple[str, int, int] | None:
    parts = text.strip().split("|")
    if len(parts) != 4 or parts[0] != QR_PREFIX:
        return None
    try:
        return parts[1], int(parts[2]), int(parts[3])
    except ValueError:
        return None


class _Pdf:
    """Small wrapper so drawing code can use millimetres measured from the top-left."""

    def __init__(self, canvas: Canvas, layout: Layout):
        self.c = canvas
        self.L = layout

    def X(self, x: float) -> float:
        return x * mm

    def Y(self, y: float) -> float:
        return (self.L.page_h - y) * mm

    def rect(self, x, y, w, h, *, stroke=1, fill=0):
        self.c.rect(self.X(x), self.Y(y + h), w * mm, h * mm, stroke=stroke, fill=fill)

    def line(self, x1, y1, x2, y2):
        self.c.line(self.X(x1), self.Y(y1), self.X(x2), self.Y(y2))

    def text(self, x, y, s, font="HFS-Regular", size=7.0, color=INK, align="left"):
        self.c.setFont(font, size)
        self.c.setFillColor(color)
        if align == "right":
            self.c.drawRightString(self.X(x), self.Y(y), s)
        elif align == "center":
            self.c.drawCentredString(self.X(x), self.Y(y), s)
        else:
            self.c.drawString(self.X(x), self.Y(y), s)


def _draw_page_frame(p: _Pdf, manifest: dict[str, Any], page_no: int) -> None:
    L = p.L
    c = p.c
    c.setFillColor(black)
    for cx, cy in L.fiducial_centers().values():
        s = L.fiducial_size
        p.rect(cx - s / 2, cy - s / 2, s, s, stroke=0, fill=1)

    pages = manifest["pageCount"]
    left = L.grid_left
    p.text(left, 14.5, APP_NAME + " · 손글씨 수집 템플릿", font="HFS-Bold", size=11)
    project = manifest["projectName"] or "이름 없는 프로젝트"
    p.text(left, 20.5, f"프로젝트: {project}", size=8, color=SOFT)
    p.text(
        left,
        25.5,
        f"템플릿 {manifest['templateId']} · {page_no} / {pages} 쪽 · 레이아웃 v{manifest['layoutVersion']}",
        size=8,
        color=SOFT,
    )
    p.text(left, 30.0, "검은 펜으로 칸 안에 한 글자씩 쓰세요. 파란 안내선은 스캔에서 지워집니다.", size=7, color=SOFT)

    # QR code between the two top fiducials, right-aligned with the grid.
    qr = QrCodeWidget(qr_payload(manifest["templateId"], page_no, pages), barLevel="M")
    x0, y0, x1, y1 = qr.getBounds()
    size = L.qr_size * mm
    d = Drawing(size, size, transform=[size / (x1 - x0), 0, 0, size / (y1 - y0), 0, 0])
    d.add(qr)
    qr_x = L.grid_left + L.cols * L.cell_w - L.qr_size
    renderPDF.draw(d, c, p.X(qr_x), p.Y(8.5 + L.qr_size))

    bottom = L.grid_top + L.rows * L.cell_h
    p.text(
        L.page_w / 2,
        bottom + 6,
        "네 모서리의 검은 사각형과 QR 코드가 가려지지 않게 전체 쪽을 스캔하거나 촬영하세요.",
        size=7,
        color=SOFT,
        align="center",
    )


def _draw_ticks(p: _Pdf, x: float, y: float, w: float, h: float) -> None:
    """Short black L marks just outside the writing box corners: fine alignment for each glyph."""
    gap, length = 0.5, 1.4
    c = p.c
    c.setStrokeColor(black)
    c.setLineWidth(0.6)
    for cx, sx in ((x, -1), (x + w, 1)):
        for cy, sy in ((y, -1), (y + h, 1)):
            ox, oy = cx + sx * gap, cy + sy * gap
            p.line(ox, oy, ox + sx * length, oy)
            p.line(ox, oy, ox, oy + sy * length)


def _draw_guides(p: _Pdf, g: GlyphEntry, x: float, y: float, s: float) -> None:
    c = p.c
    c.setStrokeColor(GUIDE)
    c.setLineWidth(0.5)
    if g.guide == "latin":
        # Cap height, x-height and baseline, as in a handwriting exercise book.
        for frac, dashed in ((0.2, True), (0.45, True), (0.75, False)):
            c.setDash(1.5, 1.5) if dashed else c.setDash()
            p.line(x + 0.8, y + s * frac, x + s - 0.8, y + s * frac)
        c.setDash()
    elif g.guide == "region" and g.region is not None:
        r = g.region
        c.setDash(1.2, 1.0)
        p.rect(x + r.x * s, y + r.y * s, r.w * s, r.h * s)
        c.setDash()
    else:
        c.setDash(1.0, 1.5)
        p.line(x + s / 2, y + 1, x + s / 2, y + s - 1)
        p.line(x + 1, y + s / 2, x + s - 1, y + s / 2)
        c.setDash()


def _draw_cell(p: _Pdf, slot: int, g: GlyphEntry) -> None:
    L = p.L
    c = p.c
    cx, cy = L.cell_origin(slot)

    c.setStrokeColor(RULE)
    c.setLineWidth(0.4)
    p.rect(cx, cy, L.cell_w, L.cell_h)

    # Label strip: id and Unicode on the left, the character to write (and its context) on the right.
    p.text(cx + 1.2, cy + 3.0, g.glyphId, font="HFS-Bold", size=5.6)
    sub = g.unicodeHex
    if g.position != "none":
        sub += f" {POSITION_LABELS[g.position]}"
    if g.variant:
        sub += f" {g.variant}"
    p.text(cx + 1.2, cy + 5.7, sub, size=5.2, color=SOFT)
    p.text(cx + L.cell_w - 1.5, cy + 5.9, g.character, font="HFS-Bold", size=12, align="right")
    if g.example:
        p.text(cx + L.cell_w - 7.0, cy + 3.0, f"예: {g.example}", size=5.6, color=SOFT, align="right")

    x, y, w, h = L.box_rect(slot)
    _draw_guides(p, g, x, y, w)
    c.setStrokeColor(SOFT)
    c.setLineWidth(0.5)
    p.rect(x, y, w, h)
    _draw_ticks(p, x, y, w, h)


def render_pdf(manifest: dict[str, Any], glyphs_by_id: dict[str, GlyphEntry], layout: Layout = LAYOUT) -> bytes:
    _register_fonts()
    buf = io.BytesIO()
    canvas = Canvas(buf, pagesize=(layout.page_w * mm, layout.page_h * mm), pageCompression=1)
    canvas.setTitle(f"{APP_NAME} template {manifest['templateId']}")
    canvas.setAuthor(APP_NAME)
    canvas.setSubject(qr_payload(manifest["templateId"], 0, manifest["pageCount"]))
    p = _Pdf(canvas, layout)
    for page in manifest["pages"]:
        _draw_page_frame(p, manifest, page["page"])
        for cell in page["cells"]:
            _draw_cell(p, cell["slot"], glyphs_by_id[cell["glyphId"]])
        canvas.showPage()
    canvas.save()
    return buf.getvalue()
