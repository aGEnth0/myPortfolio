from typing import Any

from fastapi import APIRouter, HTTPException, Query

from ..services.charsets import CATEGORIES, CharsetError, load_charsets, resolve

router = APIRouter(prefix="/charsets", tags=["charsets"])


@router.get("")
def list_charsets() -> dict[str, Any]:
    """Every character set with its size, plus the category names."""
    sets = load_charsets()
    return {"categories": CATEGORIES, "charsets": [cs.summary() for cs in sets.values()]}


@router.get("/glyphs")
def glyphs(ids: str = Query(..., description="Comma-separated charset ids")) -> dict[str, Any]:
    """Glyph entries of several sets, in catalogue order."""
    set_ids = [s for s in (x.strip() for x in ids.split(",")) if s]
    try:
        entries = resolve(set_ids)
    except CharsetError as exc:
        raise HTTPException(status_code=404, detail={"code": "unknown_charset", "message": str(exc)}) from exc
    return {"charsetIds": set_ids, "count": len(entries), "glyphs": [g.to_dict() for g in entries]}


@router.get("/{charset_id}")
def charset(charset_id: str) -> dict[str, Any]:
    sets = load_charsets()
    cs = sets.get(charset_id)
    if cs is None:
        raise HTTPException(status_code=404, detail={"code": "unknown_charset", "message": f"no set {charset_id!r}"})
    return {**cs.summary(), "glyphs": [g.to_dict() for g in cs.glyphs]}
