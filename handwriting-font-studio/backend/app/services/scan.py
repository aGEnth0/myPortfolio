"""Reads a scanned or photographed template page back into per-glyph images.

Steps: find the four corner fiducials, straighten the page with a homography, read the QR code to
learn which template page it is (trying the page both ways up), then cut out every writing box
listed in the manifest. Each crop is the raw handwriting of one glyph (the ``sourceImage``);
cleaning it up into a glyph outline is a later stage.
"""

from __future__ import annotations

import io
from dataclasses import dataclass
from typing import Any

import cv2
import numpy as np
from PIL import Image, ImageOps

from .template_pdf import parse_qr_payload

PX_PER_MM = 12.0  # about 305 dpi in the straightened page
CROP_INSET_MM = 0.9  # keeps the printed box border out of the crop
INK_THRESHOLD = 110  # grey level below which a pixel counts as ink (the blue guides stay above it)
EMPTY_INK_RATIO = 0.0025


class ScanError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


@dataclass
class GlyphCrop:
    glyphId: str
    png: bytes
    inkRatio: float

    @property
    def empty(self) -> bool:
        return self.inkRatio < EMPTY_INK_RATIO


@dataclass
class ScanResult:
    templateId: str
    page: int
    qrFound: bool
    rotated: bool
    crops: list[GlyphCrop]


def decode_image(data: bytes) -> np.ndarray:
    """Bytes of a PNG/JPEG/... into a BGR array, honouring the camera's EXIF orientation."""
    try:
        img = Image.open(io.BytesIO(data))
        img = ImageOps.exif_transpose(img).convert("RGB")
    except Exception as exc:  # Pillow raises several types for unreadable input
        raise ScanError("unreadable_image", "이미지 파일을 읽을 수 없습니다.") from exc
    return cv2.cvtColor(np.asarray(img), cv2.COLOR_RGB2BGR)


def _find_fiducials(gray: np.ndarray, expected_frac: float) -> np.ndarray | None:
    """Centres of the four corner squares as TL, TR, BR, BL, or None."""
    h, w = gray.shape
    blur = cv2.GaussianBlur(gray, (5, 5), 0)
    _, binary = cv2.threshold(blur, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
    contours, _ = cv2.findContours(binary, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)

    short = min(w, h)
    candidates = []
    for cnt in contours:
        x, y, cw, ch = cv2.boundingRect(cnt)
        side = (cw + ch) / 2
        # The page may fill only part of a photo, so accept a wide size range around the expected one.
        if side < short * expected_frac * 0.25 or side > short * expected_frac * 3:
            continue
        if not 0.6 < cw / max(ch, 1) < 1.66:
            continue
        area = cv2.contourArea(cnt)
        if area < 0.7 * cw * ch:  # squares, not ticks or letters
            continue
        mask = np.zeros_like(binary)
        cv2.drawContours(mask, [cnt], -1, 255, -1)
        fill = cv2.mean(binary, mask=mask)[0] / 255
        if fill < 0.85:  # solid, unlike the hollow finder squares of the QR code
            continue
        m = cv2.moments(cnt)
        candidates.append((m["m10"] / m["m00"], m["m01"] / m["m00"], side))
    if len(candidates) < 4:
        return None

    corners = [(0, 0), (w, 0), (w, h), (0, h)]
    chosen = []
    for cx, cy in corners:
        best = min(candidates, key=lambda c: (c[0] - cx) ** 2 + (c[1] - cy) ** 2)
        chosen.append(best)
    if len({(c[0], c[1]) for c in chosen}) != 4:
        return None
    pts = np.array([(c[0], c[1]) for c in chosen], dtype=np.float32)
    sides = [c[2] for c in chosen]
    if max(sides) > 1.8 * min(sides):
        return None
    quad_area = cv2.contourArea(pts)
    if quad_area < 0.15 * w * h:
        return None
    return pts


def _read_qr(img: np.ndarray) -> tuple[tuple[str, int, int], np.ndarray] | None:
    """Our QR payload and its corner points, or None."""
    detector = cv2.QRCodeDetector()
    for candidate in (img, cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)):
        text, points, _ = detector.detectAndDecode(candidate)
        if text:
            parsed = parse_qr_payload(text)
            if parsed and points is not None:
                return parsed, points.reshape(-1, 2)
    return None


def _qr_corner(page: np.ndarray, manifest: dict[str, Any]) -> np.ndarray:
    """The top-right area of a straightened page, where the template prints its QR code."""
    w_mm = manifest["page"]["widthMm"]
    region = page[: int(40 * PX_PER_MM), int((w_mm - 70) * PX_PER_MM) :]
    return cv2.copyMakeBorder(region, 40, 40, 40, 40, cv2.BORDER_CONSTANT, value=(255, 255, 255))


def _orient_and_read_qr(page: np.ndarray, manifest: dict[str, Any]) -> tuple[np.ndarray, tuple[str, int, int] | None, bool]:
    """Find the QR code and turn the page upright. Returns (page, payload or None, rotated)."""
    flipped = cv2.rotate(page, cv2.ROTATE_180)
    for img, rotated in ((page, False), (flipped, True)):
        found = _read_qr(_qr_corner(img, manifest))
        if found:
            return img, found[0], rotated
    found = _read_qr(page)  # anywhere on the page; its position tells which way up the page is
    if found:
        payload, points = found
        if points[:, 1].mean() > page.shape[0] / 2:
            return flipped, payload, True
        return page, payload, False
    return page, None, False


def straighten(img: np.ndarray, manifest: dict[str, Any]) -> np.ndarray:
    page = manifest["page"]
    w_mm, h_mm = page["widthMm"], page["heightMm"]
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    h, w = gray.shape
    if w > h * 1.15:  # a portrait page photographed sideways
        img = cv2.rotate(img, cv2.ROTATE_90_CLOCKWISE)
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

    expected = page["fiducialSizeMm"] / w_mm
    src = _find_fiducials(gray, expected)
    if src is None:
        raise ScanError(
            "fiducials_not_found",
            "네 모서리의 검은 사각형을 찾지 못했습니다. 쪽 전체가 보이도록 다시 스캔하거나 촬영해 주세요.",
        )
    f = page["fiducials"]
    dst = np.array(
        [[f[k]["xMm"] * PX_PER_MM, f[k]["yMm"] * PX_PER_MM] for k in ("TL", "TR", "BR", "BL")], dtype=np.float32
    )
    matrix = cv2.getPerspectiveTransform(src, dst)
    size = (int(round(w_mm * PX_PER_MM)), int(round(h_mm * PX_PER_MM)))
    return cv2.warpPerspective(img, matrix, size, flags=cv2.INTER_CUBIC, borderValue=(255, 255, 255))


def _crop_cells(page_img: np.ndarray, cells: list[dict[str, Any]]) -> list[GlyphCrop]:
    gray = cv2.cvtColor(page_img, cv2.COLOR_BGR2GRAY)
    out = []
    for cell in cells:
        b = cell["box"]
        x0 = int(round((b["xMm"] + CROP_INSET_MM) * PX_PER_MM))
        y0 = int(round((b["yMm"] + CROP_INSET_MM) * PX_PER_MM))
        x1 = int(round((b["xMm"] + b["wMm"] - CROP_INSET_MM) * PX_PER_MM))
        y1 = int(round((b["yMm"] + b["hMm"] - CROP_INSET_MM) * PX_PER_MM))
        crop = page_img[y0:y1, x0:x1]
        ink = float(np.count_nonzero(gray[y0:y1, x0:x1] < INK_THRESHOLD)) / max(crop.shape[0] * crop.shape[1], 1)
        ok, png = cv2.imencode(".png", crop)
        if not ok:
            raise ScanError("encode_failed", "글자 이미지를 만들지 못했습니다.")
        out.append(GlyphCrop(glyphId=cell["glyphId"], png=png.tobytes(), inkRatio=round(ink, 5)))
    return out


def process_scan(
    data: bytes,
    manifests: list[dict[str, Any]],
    template_id: str | None = None,
    page_no: int | None = None,
) -> ScanResult:
    if not manifests:
        raise ScanError("no_manifest", "이 프로젝트에서 만든 템플릿이 없습니다. 먼저 템플릿을 생성하세요.")
    img = decode_image(data)
    by_id = {m["templateId"]: m for m in manifests}

    # Every template shares the page geometry, so any manifest can straighten the page.
    reference = by_id.get(template_id or "", manifests[0])
    page_img = straighten(img, reference)

    page_img, qr, rotated = _orient_and_read_qr(page_img, reference)

    if qr is not None:
        qr_template, qr_page, _ = qr
        if template_id and template_id != qr_template:
            raise ScanError("template_mismatch", "고른 템플릿과 스캔한 쪽의 QR 코드가 다릅니다.")
        if qr_template not in by_id:
            raise ScanError(
                "unknown_template",
                f"QR 코드의 템플릿({qr_template})이 이 프로젝트에 없습니다. 다른 프로젝트의 템플릿인지 확인하세요.",
            )
        template_id, page_no = qr_template, qr_page
    elif not (template_id and page_no):
        raise ScanError(
            "qr_not_found",
            "QR 코드를 읽지 못했습니다. 템플릿과 쪽 번호를 직접 골라 다시 올려 주세요.",
        )

    manifest = by_id.get(template_id or "")
    if manifest is None:
        raise ScanError("unknown_template", "고른 템플릿이 이 프로젝트에 없습니다.")
    pages = {p["page"]: p for p in manifest["pages"]}
    if page_no not in pages:
        raise ScanError("unknown_page", f"템플릿에 {page_no}쪽이 없습니다.")

    crops = _crop_cells(page_img, pages[page_no]["cells"])
    return ScanResult(
        templateId=manifest["templateId"], page=page_no, qrFound=qr is not None, rotated=rotated, crops=crops
    )
