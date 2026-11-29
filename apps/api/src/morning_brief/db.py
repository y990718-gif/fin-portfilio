"""MongoDB 연결과 인덱스.

컬렉션 구조(스키마)를 바꾸면 이미 쌓인 데이터와 어긋난다. 바꿀 때는 AGENTS.md 의 "데이터 구조" 절을 먼저 본다.

- briefings          하루 한 건. date(YYYY-MM-DD) 로 구분한다.
- quotes             지표별 일별 시세. (ticker, trade_date) 로 구분한다. 추이 그래프용.
- articles           수집한 기사 원문 정보. link 로 중복을 막는다.
- push_subscriptions 알림을 받을 기기. endpoint 로 구분한다.
- market_maps        나스닥 100 히트맵(구성 종목 시가총액·등락률). (index, trade_date) 로 구분한다.
- events             일정(FOMC·금통위·실적 발표). key 로 구분하고 하루 전 알림을 보냈는지 적어 둔다.
- alerts             GPT 가 고른 긴급 이슈. link 로 중복을 막는다.
- watch_seen         긴급 이슈 감시가 이미 본 기사 링크. 사흘 뒤 저절로 지워진다.
- sentiment          시장 심리(CNN 공포·탐욕 지수). (index, date) 로 구분하고 최근 추이를 함께 둔다.
"""

from __future__ import annotations

from functools import lru_cache

from pymongo import ASCENDING, DESCENDING, MongoClient
from pymongo.database import Database

from .config import Settings, get_settings


def connect(settings: Settings) -> Database:
    """MongoDB 에 연결한다. 시각은 시간대 포함(tz_aware)으로 받고, 10초 안에 서버를 못 찾으면 실패한다."""
    client = MongoClient(settings.mongodb_uri, tz_aware=True, serverSelectionTimeoutMS=10_000)
    return client[settings.mongodb_db]


def ensure_indexes(db: Database) -> None:
    """컬렉션별 중복 방지(unique) 인덱스와 watch_seen 사흘 자동 삭제(TTL)를 만든다. 이미 있으면 그대로 둔다."""
    db.briefings.create_index([("date", ASCENDING)], unique=True)
    db.quotes.create_index([("ticker", ASCENDING), ("trade_date", ASCENDING)], unique=True)
    db.articles.create_index([("link", ASCENDING)], unique=True)
    db.articles.create_index([("collected_at", DESCENDING)])
    db.push_subscriptions.create_index([("endpoint", ASCENDING)], unique=True)
    db.market_maps.create_index([("index", ASCENDING), ("trade_date", ASCENDING)], unique=True)
    db.events.create_index([("key", ASCENDING)], unique=True)
    db.events.create_index([("date", ASCENDING)])
    db.sentiment.create_index([("index", ASCENDING), ("date", ASCENDING)], unique=True)
    db.alerts.create_index([("link", ASCENDING)], unique=True)
    db.alerts.create_index([("created_at", DESCENDING)])
    db.watch_seen.create_index([("link", ASCENDING)], unique=True)
    db.watch_seen.create_index([("seen_at", ASCENDING)], expireAfterSeconds=3 * 24 * 3600)


@lru_cache
def get_db() -> Database:
    db = connect(get_settings())
    ensure_indexes(db)
    return db
