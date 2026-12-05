"""
Service-to-service authentication & verified user identity middleware.

Every request to the AI service (except /health and /ready) must carry:
1. A valid Bearer token matching INTERNAL_API_SECRET.
2. For user-scoped routes, a verified X-User-Id header propagated from the API gateway.
"""
import hmac
import logging
from typing import Optional

from fastapi import Header, HTTPException, Request, status
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

from app.config import settings

logger = logging.getLogger(__name__)

# Routes that do not require auth (health probes for orchestrators/LBs)
PUBLIC_PATHS = frozenset({"/health", "/ready"})
DEV_ONLY_PUBLIC_PATHS = frozenset({"/docs", "/openapi.json", "/redoc"})


class InternalAuthMiddleware(BaseHTTPMiddleware):
    """Reject requests without a valid Bearer token matching INTERNAL_API_SECRET."""

    async def dispatch(self, request: Request, call_next):
        if request.method == "OPTIONS":
            return await call_next(request)

        path = request.url.path.rstrip("/") or "/"

        if path in PUBLIC_PATHS or (
            settings.ENVIRONMENT != "production" and path in DEV_ONLY_PUBLIC_PATHS
        ):
            return await call_next(request)

        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            logger.warning("Rejected request to %s: missing Authorization header", path)
            return JSONResponse(
                status_code=status.HTTP_401_UNAUTHORIZED,
                content={"detail": "Missing or malformed Authorization header. Expected 'Bearer <token>'."},
            )

        token = auth_header[len("Bearer "):]
        # Constant-time comparison to prevent timing attacks
        if not hmac.compare_digest(token, settings.INTERNAL_API_SECRET):
            logger.warning("Rejected request to %s: invalid token", path)
            return JSONResponse(
                status_code=status.HTTP_403_FORBIDDEN,
                content={"detail": "Invalid service token."},
            )

        return await call_next(request)


async def require_user_id(
    x_user_id: Optional[str] = Header(default=None, alias="X-User-Id"),
) -> str:
    """Require a verified X-User-Id header from the gateway; disallow anonymous buckets."""
    cleaned = (x_user_id or "").strip()
    if not cleaned or cleaned.lower() == "anonymous":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid X-User-Id header.",
        )
    if len(cleaned) > 128:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid X-User-Id header.",
        )
    return cleaned


async def require_admin_role(
    x_user_role: Optional[str] = Header(default=None, alias="X-User-Role"),
) -> str:
    """Require X-User-Role: admin propagated from gateway for privileged routes."""
    if (x_user_role or "").strip().lower() != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator role required.",
        )
    return "admin"


def assert_user_owns(verified_user_id: str, candidate_id: Optional[str]) -> str:
    """Ensure any supplied candidate_id matches the verified X-User-Id."""
    if candidate_id is not None and candidate_id.strip() and candidate_id.strip() != verified_user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: candidate_id does not match authenticated user.",
        )
    return verified_user_id
