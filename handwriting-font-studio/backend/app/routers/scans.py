import base64
import json

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from ..config import MAX_SCAN_BYTES
from ..schemas import ScanGlyph, ScanResponse
from ..services.scan import ScanError, process_scan

router = APIRouter(prefix="/scans", tags=["scans"])


@router.post("", response_model=ScanResponse)
async def upload_scan(
    file: UploadFile = File(..., description="A scan or photo of one filled-in template page"),
    manifests: str = Form(..., description="JSON array of the project's template manifests"),
    templateId: str | None = Form(None, description="Only needed when the QR code cannot be read"),
    page: int | None = Form(None, description="Only needed when the QR code cannot be read"),
) -> ScanResponse:
    data = await file.read()
    if not data:
        raise HTTPException(400, detail={"code": "empty_file", "message": "빈 파일입니다."})
    if len(data) > MAX_SCAN_BYTES:
        raise HTTPException(413, detail={"code": "file_too_large", "message": "파일이 너무 큽니다."})
    try:
        parsed = json.loads(manifests)
        if isinstance(parsed, dict):
            parsed = [parsed]
        if not isinstance(parsed, list):
            raise ValueError
    except ValueError as exc:
        raise HTTPException(400, detail={"code": "bad_manifest", "message": "manifests must be a JSON array"}) from exc
    try:
        result = process_scan(data, parsed, templateId or None, page)
    except ScanError as exc:
        status = 422 if exc.code in ("fiducials_not_found", "qr_not_found", "unreadable_image") else 400
        raise HTTPException(status, detail={"code": exc.code, "message": exc.message}) from exc
    except (KeyError, TypeError) as exc:
        raise HTTPException(400, detail={"code": "bad_manifest", "message": f"manifest is missing {exc}"}) from exc
    return ScanResponse(
        templateId=result.templateId,
        page=result.page,
        qrFound=result.qrFound,
        rotated=result.rotated,
        glyphs=[
            ScanGlyph(
                glyphId=c.glyphId,
                inkRatio=c.inkRatio,
                empty=c.empty,
                imageDataUrl="data:image/png;base64," + base64.b64encode(c.png).decode("ascii"),
            )
            for c in result.crops
        ],
    )
