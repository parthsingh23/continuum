from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import get_db

router = APIRouter(tags=["health"])


@router.get("/health", summary="Check API liveness")
async def health_check() -> dict[str, str]:
    """Return process health; this endpoint intentionally does not imply DB readiness."""
    return {"status": "ok", "service": "continuum-api"}


@router.get("/health/ready", summary="Check API and database readiness")
def readiness_check(db: Session = Depends(get_db)) -> dict[str, str]:
    try:
        db.execute(text("SELECT 1"))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"code": "DATABASE_UNAVAILABLE"},
        ) from exc
    return {"status": "ready", "database": "reachable"}
