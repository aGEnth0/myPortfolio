import base64
import re

from fastapi import APIRouter, HTTPException

from ..schemas import TemplateRequest, TemplateResponse
from ..services.charsets import CharsetError, resolve
from ..services.template_pdf import build_manifest, render_pdf

router = APIRouter(prefix="/templates", tags=["templates"])


@router.post("", response_model=TemplateResponse)
def create_template(req: TemplateRequest) -> TemplateResponse:
    """Lay out the chosen sets on A4 pages and return the PDF with its manifest.

    The server keeps nothing: the browser stores the manifest with the project and sends it back
    with each scan.
    """
    ids = list(dict.fromkeys(req.charsetIds))
    try:
        glyphs = resolve(ids)
    except CharsetError as exc:
        raise HTTPException(status_code=404, detail={"code": "unknown_charset", "message": str(exc)}) from exc
    manifest = build_manifest(glyphs, ids, req.projectName.strip())
    pdf = render_pdf(manifest, {g.glyphId: g for g in glyphs})
    slug = re.sub(r"[^0-9A-Za-z가-힣_-]+", "-", req.projectName.strip()).strip("-") or "template"
    return TemplateResponse(
        templateId=manifest["templateId"],
        fileName=f"{slug}-{manifest['templateId']}.pdf",
        manifest=manifest,
        pdfBase64=base64.b64encode(pdf).decode("ascii"),
    )
