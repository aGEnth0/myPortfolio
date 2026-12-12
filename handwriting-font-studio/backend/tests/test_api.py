import base64
import json

from fastapi.testclient import TestClient

from app.main import app

from .helpers import render_page, to_jpeg, write_in_cells

client = TestClient(app)


def test_health():
    r = client.get("/api/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"


def test_charsets_listing_and_glyphs():
    data = client.get("/api/charsets").json()
    ids = [c["id"] for c in data["charsets"]]
    assert "hangul-choseong" in ids and "latin-upper" in ids
    one = client.get("/api/charsets/digits").json()
    assert [g["character"] for g in one["glyphs"]] == list("0123456789")
    many = client.get("/api/charsets/glyphs", params={"ids": "digits,latin-upper"}).json()
    assert many["count"] == 36
    assert client.get("/api/charsets/nope").status_code == 404
    assert client.get("/api/charsets/glyphs", params={"ids": "nope"}).status_code == 404


def test_template_then_scan_roundtrip():
    r = client.post("/api/templates", json={"charsetIds": ["digits", "latin-upper"], "projectName": "내 글씨"})
    assert r.status_code == 200
    body = r.json()
    manifest = body["manifest"]
    assert body["fileName"].endswith(".pdf") and "내-글씨" in body["fileName"]
    pdf = base64.b64decode(body["pdfBase64"])
    assert manifest["glyphCount"] == 36 and manifest["pageCount"] == 1

    img = render_page(pdf, 0)
    cells = manifest["pages"][0]["cells"]
    write_in_cells(img, cells[:5])
    r = client.post(
        "/api/scans",
        files={"file": ("scan.jpg", to_jpeg(img), "image/jpeg")},
        data={"manifests": json.dumps([manifest])},
    )
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["page"] == 1 and out["templateId"] == manifest["templateId"]
    filled = [g["glyphId"] for g in out["glyphs"] if not g["empty"]]
    assert filled == [c["glyphId"] for c in cells[:5]]
    assert out["glyphs"][0]["imageDataUrl"].startswith("data:image/png;base64,")


def test_template_errors():
    assert client.post("/api/templates", json={"charsetIds": []}).status_code == 422
    r = client.post("/api/templates", json={"charsetIds": ["nope"]})
    assert r.status_code == 404 and r.json()["detail"]["code"] == "unknown_charset"


def test_scan_errors():
    r = client.post("/api/scans", files={"file": ("x.png", b"not an image", "image/png")}, data={"manifests": "[{}]"})
    assert r.status_code == 422 and r.json()["detail"]["code"] == "unreadable_image"
    r = client.post("/api/scans", files={"file": ("x.png", b"x", "image/png")}, data={"manifests": "{bad"})
    assert r.status_code == 400 and r.json()["detail"]["code"] == "bad_manifest"
