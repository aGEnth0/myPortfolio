import cv2
import numpy as np
import pytest

from app.services.charsets import resolve
from app.services.scan import ScanError, process_scan
from app.services.template_pdf import build_manifest, render_pdf

from .helpers import photograph, render_page, to_jpeg, write_in_cells


@pytest.fixture(scope="module")
def template():
    ids = ["hangul-choseong", "hangul-choseong-variants", "latin-upper"]
    glyphs = resolve(ids)
    manifest = build_manifest(glyphs, ids, "scan test")
    return manifest, render_pdf(manifest, {g.glyphId: g for g in glyphs})


@pytest.mark.parametrize("variant", ["flat", "photo", "upside-down", "sideways"])
def test_scan_maps_written_cells_to_their_glyph_ids(template, variant):
    manifest, pdf = template
    page_no = 2
    cells = manifest["pages"][page_no - 1]["cells"]
    written = cells[::3] + [cells[-1]]
    img = render_page(pdf, page_no - 1)
    write_in_cells(img, written)
    if variant != "flat":
        img = photograph(img, rotate180=variant == "upside-down", sideways=variant == "sideways")

    result = process_scan(to_jpeg(img), [manifest])
    assert result.templateId == manifest["templateId"] and result.page == page_no and result.qrFound
    assert result.rotated == (variant == "upside-down")
    assert [c.glyphId for c in result.crops] == [c["glyphId"] for c in cells]
    assert {c.glyphId for c in result.crops if not c.empty} == {c["glyphId"] for c in written}

    # The drawn mark sits in the middle of its own crop: the crop is the right box, not a neighbour.
    for crop in result.crops:
        if crop.empty:
            continue
        gray = cv2.imdecode(np.frombuffer(crop.png, np.uint8), cv2.IMREAD_GRAYSCALE)
        ys, xs = np.nonzero(gray < 110)
        h, w = gray.shape
        assert abs(xs.mean() / w - 0.5) < 0.06 and abs(ys.mean() / h - 0.5) < 0.06


def test_blank_page_has_no_ink(template):
    manifest, pdf = template
    result = process_scan(to_jpeg(render_page(pdf, 0)), [manifest])
    assert all(c.empty for c in result.crops)


def test_unknown_template_is_rejected(template):
    manifest, pdf = template
    other = dict(manifest, templateId="000000000000")
    with pytest.raises(ScanError) as err:
        process_scan(to_jpeg(render_page(pdf, 0)), [other])
    assert err.value.code == "unknown_template"


def test_manual_page_when_qr_is_covered(template):
    manifest, pdf = template
    img = render_page(pdf, 1)
    cv2.rectangle(img, (1350, 55), (1520, 225), (255, 255, 255), -1)  # tape over the QR code
    with pytest.raises(ScanError) as err:
        process_scan(to_jpeg(img), [manifest])
    assert err.value.code == "qr_not_found"
    result = process_scan(to_jpeg(img), [manifest], manifest["templateId"], 2)
    assert result.page == 2 and not result.qrFound


def test_page_without_fiducials_is_rejected(template):
    manifest, _ = template
    blank = np.full((1000, 700, 3), 255, np.uint8)
    with pytest.raises(ScanError) as err:
        process_scan(to_jpeg(blank), [manifest])
    assert err.value.code == "fiducials_not_found"
