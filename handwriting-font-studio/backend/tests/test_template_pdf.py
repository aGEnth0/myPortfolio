import math
import re

import cv2
import pypdfium2 as pdfium
import pytest

from app.services.charsets import load_charsets, resolve
from app.services.template_pdf import LAYOUT, build_manifest, parse_qr_payload, render_pdf

from .helpers import render_page

ID_RE = re.compile(r"\b(?:CHO|JUNG|JONG|SYL|LAT|DIG|SYM)-[0-9A-F]{4,6}(?:-V\d)?\b")


def make(ids, name="테스트"):
    glyphs = resolve(ids)
    manifest = build_manifest(glyphs, ids, name)
    return glyphs, manifest, render_pdf(manifest, {g.glyphId: g for g in glyphs})


def page_texts(pdf):
    doc = pdfium.PdfDocument(pdf)
    return [doc[i].get_textpage().get_text_range() for i in range(len(doc))]


@pytest.mark.parametrize(
    "ids",
    [
        ["hangul-choseong", "hangul-jungseong", "hangul-jongseong"],
        ["hangul-choseong-variants", "hangul-jungseong-variants", "hangul-jongseong-variants"],
        ["latin-upper", "latin-lower", "digits"],
        [k for k, v in load_charsets().items() if v.default],
    ],
    ids=["jamo-base", "jamo-variants", "latin-digits", "defaults"],
)
def test_pdf_pages_list_the_manifest_glyphs_in_order(ids):
    glyphs, manifest, pdf = make(ids)
    assert pdf.startswith(b"%PDF")
    assert manifest["glyphCount"] == len(glyphs)
    assert manifest["pageCount"] == math.ceil(len(glyphs) / LAYOUT.per_page)
    texts = page_texts(pdf)
    assert len(texts) == manifest["pageCount"]

    placed = [c for p in manifest["pages"] for c in p["cells"]]
    assert [c["glyphId"] for c in placed] == [g.glyphId for g in glyphs]
    assert [c["index"] for c in placed] == list(range(len(glyphs)))

    by_id = {g.glyphId: g for g in glyphs}
    for page, text in zip(manifest["pages"], texts):
        assert len(page["cells"]) <= LAYOUT.per_page
        # Glyph ids printed on the page are exactly the manifest's, in reading order.
        assert ID_RE.findall(text) == [c["glyphId"] for c in page["cells"]]
        for c in page["cells"]:
            g = by_id[c["glyphId"]]
            assert c["unicode"] == g.unicode and c["character"] == g.character
            assert g.unicodeHex in text
        assert f"{page['page']} / {manifest['pageCount']}" in text


def test_writing_boxes_are_large_and_inside_the_page():
    _, manifest, _ = make(["hangul-syllables-core"])
    for page in manifest["pages"]:
        boxes = [c["box"] for c in page["cells"]]
        for b in boxes:
            assert b["wMm"] >= 24 and b["hMm"] >= 24
            assert 15 < b["xMm"] and b["xMm"] + b["wMm"] < 195
            assert 30 < b["yMm"] and b["yMm"] + b["hMm"] < 280  # clear of header, footer and fiducials
        for a, b in zip(boxes, boxes[1:]):
            overlap_x = a["xMm"] < b["xMm"] + b["wMm"] and b["xMm"] < a["xMm"] + a["wMm"]
            overlap_y = a["yMm"] < b["yMm"] + b["hMm"] and b["yMm"] < a["yMm"] + a["hMm"]
            assert not (overlap_x and overlap_y)


def test_each_page_qr_names_template_and_page():
    _, manifest, pdf = make(["latin-upper", "latin-lower", "digits"])
    detector = cv2.QRCodeDetector()
    for i in range(manifest["pageCount"]):
        text, _, _ = detector.detectAndDecode(render_page(pdf, i))
        assert parse_qr_payload(text) == (manifest["templateId"], i + 1, manifest["pageCount"])
