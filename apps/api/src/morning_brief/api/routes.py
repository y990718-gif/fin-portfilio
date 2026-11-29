"""앱(apps/web)이 부르는 API. 모든 경로는 /api 로 시작한다."""

from __future__ import annotations

from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request, Response
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from pymongo.database import Database

from .. import images, live, push, store
from ..collect import events
from ..config import KST, Settings, get_settings
from ..db import get_db

router = APIRouter(prefix="/api")

_B64URL = r"^[A-Za-z0-9_\-=]+$"


def db_dep() -> Database:
    """FastAPI 의존성: 요청마다 같은 DB 핸들을 넘긴다. 시험에서는 dependency_overrides 로 가짜 DB 를 끼운다."""
    return get_db()


def settings_dep() -> Settings:
    """FastAPI 의존성: 설정. 시험에서는 dependency_overrides 로 시험용 설정을 끼운다."""
    return get_settings()


class PushKeys(BaseModel):
    p256dh: str = Field(max_length=200, pattern=_B64URL)
    auth: str = Field(max_length=100, pattern=_B64URL)


class PushSubscriptionIn(BaseModel):
    endpoint: str = Field(max_length=1000)
    keys: PushKeys


class EndpointIn(BaseModel):
    endpoint: str = Field(max_length=1000)


@router.get("/health")
def health(db: Database = Depends(db_dep)) -> dict:
    db.command("ping")
    return {"ok": True}


@router.get("/briefings/latest")
def latest_briefing(db: Database = Depends(db_dep)) -> dict:
    briefing = store.latest_briefing(db)
    if briefing is None:
        raise HTTPException(404, "아직 만들어진 브리핑이 없습니다.")
    return briefing


_DATE = r"^\d{4}-\d{2}-\d{2}$"


@router.get("/briefings")
def list_briefings(
    limit: int = Query(30, ge=1, le=100),
    before: str | None = Query(None, pattern=_DATE),
    db: Database = Depends(db_dep),
) -> list[dict]:
    """최신순. before 를 주면 그날보다 앞선 것만 (무한 스크롤 다음 쪽)"""
    return store.list_briefings(db, limit, before)


@router.get("/briefings/range")
def briefing_range(db: Database = Depends(db_dep)) -> dict:
    return store.briefing_range(db)


@router.get("/briefings/nearest")
def nearest_briefings(date: str = Query(pattern=_DATE), db: Database = Depends(db_dep)) -> dict:
    """그날 브리핑이 있는지와 바로 앞·뒤 날짜 (날짜로 찾기)"""
    return store.nearest_briefings(db, date)


@router.get("/briefings/{date}")
def get_briefing(date: str = Path(pattern=r"^\d{4}-\d{2}-\d{2}$"), db: Database = Depends(db_dep)) -> dict:
    briefing = store.get_briefing(db, date)
    if briefing is None:
        raise HTTPException(404, f"{date} 브리핑이 없습니다.")
    return briefing


@router.get("/heatmap/latest")
def latest_heatmap(db: Database = Depends(db_dep)) -> dict:
    market_map = store.latest_market_map(db)
    if market_map is None:
        raise HTTPException(404, "아직 히트맵 데이터가 없습니다.")
    return market_map


@router.get("/live")
async def live_quotes(request: Request) -> StreamingResponse:
    hub: live.LiveHub = request.app.state.live
    try:
        queue = hub.join()
    except live.HubFull:
        raise HTTPException(503, "실시간 시세 접속이 많아요. 잠시 뒤 다시 열어 주세요.") from None
    # 프록시(Caddy)가 묶어 보내지 않게 캐시·버퍼를 끄라고 알린다
    headers = {"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}
    return StreamingResponse(live.events(hub, queue), media_type="text/event-stream", headers=headers)


@router.get("/live/status")
def live_status(request: Request) -> dict:
    hub: live.LiveHub = request.app.state.live
    return {
        "connected": hub.connected,
        "clients": hub.clients,
        "tickers": len(hub.tickers),
        "max_clients": live.MAX_CLIENTS,
    }


@router.get("/sentiment/latest")
def latest_sentiment(db: Database = Depends(db_dep)) -> dict:
    sentiment = store.latest_sentiment(db)
    if sentiment is None:
        raise HTTPException(404, "아직 시장 심리 데이터가 없습니다.")
    return sentiment


@router.get("/study")
def study_notes(limit: int = Query(60, ge=1, le=200), db: Database = Depends(db_dep)) -> list[dict]:
    """공부 탭: 지난 브리핑의 필기 개념·퀴즈를 모아 테마 노트·오답 노트로 쓴다 (최신순)."""
    return store.study_notes(db, limit)


@router.get("/events/upcoming")
def upcoming_events(days: int = Query(60, ge=1, le=366), db: Database = Depends(db_dep)) -> list[dict]:
    today = datetime.now(KST).date()
    found = store.upcoming_events(db, today.isoformat(), (today + timedelta(days=days)).isoformat())
    # 생중계·IR 주소는 코드에 적은 공식 주소라 저장하지 않고 내보낼 때 붙인다 (주소를 고치면 바로 반영)
    return [events.with_watch(event) for event in found]


@router.get("/alerts")
def recent_alerts(limit: int = Query(20, ge=1, le=100), db: Database = Depends(db_dep)) -> list[dict]:
    return store.recent_alerts(db, limit)


@router.get("/quotes/{ticker}/history")
def quote_history(
    ticker: str = Path(max_length=20, pattern=r"^[\w^=.\-]+$"),
    days: int = Query(30, ge=1, le=365),
    db: Database = Depends(db_dep),
) -> list[dict]:
    return store.quote_history(db, ticker, days)


@router.get("/images/{key:path}")
def news_image(key: str, settings: Settings = Depends(settings_dep)) -> Response:
    """뉴스 대표 이미지. 스토리지는 내부망에만 있으므로 API 가 대신 꺼내 준다"""
    if not settings.images_enabled or not images.KEY_PATTERN.match(key):
        raise HTTPException(404, "없는 이미지입니다.")
    data = images.get_store(settings).get(key)
    if data is None:
        raise HTTPException(404, "없는 이미지입니다.")
    # 키에 날짜와 기사 주소 해시가 들어 있어 내용이 바뀌지 않으므로 오래 캐시한다
    return Response(
        data, media_type="image/webp", headers={"Cache-Control": "public, max-age=31536000, immutable"}
    )


def _require_push(settings: Settings) -> None:
    if not settings.push_enabled:
        raise HTTPException(503, "서버에 알림 설정(VAPID)이 없습니다.")


@router.get("/push/public-key")
def push_public_key(settings: Settings = Depends(settings_dep)) -> dict:
    _require_push(settings)
    return {"public_key": settings.vapid_public_key}


@router.post("/push/subscriptions", status_code=201)
def subscribe(
    body: PushSubscriptionIn,
    request: Request,
    db: Database = Depends(db_dep),
    settings: Settings = Depends(settings_dep),
) -> dict:
    _require_push(settings)
    if not push.is_allowed_endpoint(body.endpoint):
        raise HTTPException(400, "지원하지 않는 알림 주소입니다.")
    try:
        created = store.add_push_subscription(
            db, body.model_dump(), request.headers.get("user-agent"), datetime.now(KST)
        )
    except ValueError as e:
        raise HTTPException(409, str(e)) from e
    return {"created": created}


@router.post("/push/unsubscribe")
def unsubscribe(body: EndpointIn, db: Database = Depends(db_dep)) -> dict:
    return {"removed": store.remove_push_subscription(db, body.endpoint)}


@router.post("/push/test")
def send_test_push(
    body: EndpointIn, db: Database = Depends(db_dep), settings: Settings = Depends(settings_dep)
) -> dict:
    """이미 등록된 이 기기에만 시험 알림을 보낸다."""
    _require_push(settings)
    subscription = store.get_push_subscription(db, body.endpoint)
    if subscription is None:
        raise HTTPException(404, "등록되지 않은 기기입니다. 알림을 먼저 켜 주세요.")
    outcome = push.send(
        settings,
        subscription,
        {"title": "알림 테스트", "body": "내일 아침 브리핑도 이렇게 도착해요.", "url": "/"},
    )
    if outcome == "gone":
        store.remove_push_subscription(db, body.endpoint)
    return {"result": outcome}
