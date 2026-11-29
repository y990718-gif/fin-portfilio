"""FastAPI 앱. 실행: `uvicorn morning_brief.api:app` (로컬은 `pnpm dev:api`)."""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI

from ..config import Settings, get_settings
from ..live import LiveHub
from .routes import router
from .web import mount_web


def create_app(settings: Settings | None = None) -> FastAPI:
    """API 앱을 만든다. 빌드된 화면(WEB_DIST)이 있으면 함께 서빙한다. 시험은 settings 를 넘겨 쓴다."""
    settings = settings or get_settings()
    app = FastAPI(
        title="아침 경제 브리핑 API",
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
        redoc_url=None,
    )
    # 장중 실시간 시세 중계소. 앱이 열려 있을 때만 Yahoo 에 붙는다 (live.py)
    app.state.live = LiveHub()
    app.include_router(router)
    if settings.web_dist and (Path(settings.web_dist) / "index.html").is_file():
        mount_web(app, Path(settings.web_dist))
    return app


app = create_app()
