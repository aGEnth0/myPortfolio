from fastapi import APIRouter

from ..config import API_VERSION, APP_NAME
from ..schemas import Health

router = APIRouter(tags=["health"])


@router.get("/health", response_model=Health)
def health() -> Health:
    return Health(status="ok", app=APP_NAME, version=API_VERSION)
