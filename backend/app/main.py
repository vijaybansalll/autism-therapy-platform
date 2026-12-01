"""Starlette ASGI application entry point for the Autism Therapy Platform backend."""

from __future__ import annotations

import logging

from starlette.applications import Starlette
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
from starlette.requests import Request

from app.config import get_settings, load_env_files
from app.http.responses import api_error
from app.routes import admin, ai, health, practice, videos

load_env_files()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


async def _http_exception_handler(
    _request: Request, exc: StarletteHTTPException
):
    detail = exc.detail if isinstance(exc.detail, str) else "Request error"
    return api_error(detail, exc.status_code)


async def _unhandled_exception_handler(_request: Request, exc: Exception):
    logger.exception("Unhandled backend exception: %s", exc)
    return api_error("Internal server error", 500)


def create_app() -> Starlette:
    settings = get_settings()
    all_routes = [
        *health.routes,
        *videos.routes,
        *practice.routes,
        *admin.routes,
        *ai.routes,
    ]
    middleware = [
        Middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origins,
            allow_credentials=True,
            allow_methods=["*"],
            allow_headers=["*"],
            expose_headers=["Content-Range", "Accept-Ranges", "Content-Length"],
        )
    ]
    return Starlette(
        routes=all_routes,
        middleware=middleware,
        exception_handlers={
            StarletteHTTPException: _http_exception_handler,
            Exception: _unhandled_exception_handler,
        },
    )


app = create_app()
