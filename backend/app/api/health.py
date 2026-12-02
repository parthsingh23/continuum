from fastapi import APIRouter

router = APIRouter(tags=["health"])


@router.get("/health", summary="Check API health")
async def health_check() -> dict[str, str]:
    """Return process health; this endpoint intentionally does not imply DB readiness."""
    return {"status": "ok", "service": "continuum-api"}
