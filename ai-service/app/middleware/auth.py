"""
Service-to-service authentication middleware.

Every request to the AI service (except /health and /ready) must carry a valid
Bearer token that matches INTERNAL_API_SECRET. The gateway sets this header on
every outgoing request to the AI service.
"""
import hmac
import logging
from fastapi import Request, HTTPException, status
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

from app.config import settings

logger = logging.getLogger(__name__)

# Routes that do not require auth (health probes for orchestrators/LBs)
PUBLIC_PATHS = frozenset({"/health", "/ready", "/metrics", "/docs", "/openapi.json", "/redoc"})


class InternalAuthMiddleware(BaseHTTPMiddleware):
    """Reject requests without a valid Bearer token matching INTERNAL_API_SECRET."""

    async def dispatch(self, request: Request, call_next):
        path = request.url.path.rstrip("/")

        # Allow health probes and docs without auth
        if path in PUBLIC_PATHS:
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
