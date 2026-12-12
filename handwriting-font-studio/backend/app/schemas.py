"""Request and response models of the HTTP API."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class Health(BaseModel):
    status: str
    app: str
    version: str


class TemplateRequest(BaseModel):
    charsetIds: list[str] = Field(min_length=1, description="Ids from GET /api/charsets")
    projectName: str = Field(default="", max_length=80)


class TemplateResponse(BaseModel):
    templateId: str
    fileName: str
    manifest: dict[str, Any]
    pdfBase64: str


class ScanGlyph(BaseModel):
    glyphId: str
    inkRatio: float
    empty: bool
    imageDataUrl: str


class ScanResponse(BaseModel):
    templateId: str
    page: int
    qrFound: bool
    rotated: bool
    glyphs: list[ScanGlyph]


class ApiError(BaseModel):
    code: str
    message: str
