"""FastAPI entry point: ``uvicorn app.main:app --reload`` from the backend folder."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import API_VERSION, APP_NAME, CORS_ORIGINS
from .routers import charsets, health, scans, templates
from .services.charsets import load_charsets


def create_app() -> FastAPI:
    app = FastAPI(title=f"{APP_NAME} API", version=API_VERSION)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=CORS_ORIGINS,
        allow_methods=["GET", "POST"],
        allow_headers=["*"],
    )
    for r in (health.router, charsets.router, templates.router, scans.router):
        app.include_router(r, prefix="/api")
    load_charsets()  # fail at start-up, not on the first request, if the data is broken
    return app


app = create_app()
