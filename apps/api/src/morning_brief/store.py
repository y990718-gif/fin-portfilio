"""MongoDB 읽기·쓰기. 컬렉션 구조는 db.py 상단 설명을 따른다."""

from __future__ import annotations

from datetime import datetime

from pymongo import ASCENDING, DESCENDING
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from .collect.market import Quote
from .collect.news import Article

# 기기 등록 상한. 혼자 쓰는 앱이라 넉넉하다. 누가 주소를 알아내 등록을 쏟아 넣는 것을 막는다.
MAX_PUSH_SUBSCRIPTIONS = 20

# API 로 내보낼 때 숨기는 필드. error 는 서버 로그 확인용이다.
_BRIEFING_PUBLIC = {"_id": 0, "error": 0}

# 지난 브리핑 목록에 그날의 등락률을 함께 내보낼 지표 (코스피, 원/달러)
LIST_TICKERS = ("^KS11", "KRW=X")


def save_quotes(db: Database, quotes: list[Quote], now: datetime) -> None:
    """지표별 시세를 (ticker, trade_date) 기준으로 덮어쓴다. 같은 거래일을 다시 받아도 한 건이다."""
    for q in quotes:
        doc = q.to_doc()
        db.quotes.update_one(
            {"ticker": doc["ticker"], "trade_date": doc["trade_date"]},
            {"$set": {**doc, "collected_at": now}},
            upsert=True,
        )


def insert_missing_quotes(db: Database, quotes: list[Quote], now: datetime) -> int:
    """없는 (ticker, trade_date) 만 넣고 넣은 개수를 돌려준다. 아침에 수집해 둔 값은 덮어쓰지 않는다."""
    added = 0
    for q in quotes:
        doc = q.to_doc()
        result = db.quotes.update_one(
            {"ticker": doc["ticker"], "trade_date": doc["trade_date"]},
            {"$setOnInsert": {**doc, "collected_at": now}},
            upsert=True,
        )
        added += result.upserted_id is not None
    return added


def save_articles(db: Database, date_iso: str, articles: list[Article], now: datetime) -> None:
    """처음 보는 기사만 넣는다. 링크 없는 기사는 중복을 가릴 수 없어 건너뛴다."""
    for a in articles:
        if not a.link:
            continue
        db.articles.update_one(
            {"link": a.link},
            {"$setOnInsert": {**a.to_doc(), "briefing_date": date_iso, "collected_at": now}},
            upsert=True,
        )


def save_briefing(db: Database, briefing: dict) -> None:
    """같은 날짜로 다시 만들면 덮어쓴다."""
    db.briefings.replace_one({"date": briefing["date"]}, briefing, upsert=True)


def update_content(db: Database, date_iso: str, fields: dict) -> None:
    """저장된 브리핑의 content 안 필드만 바꾼다. 나중에 채우는 항목(키워드·이미지 등)에 쓴다."""
    db.briefings.update_one({"date": date_iso}, {"$set": {f"content.{k}": v for k, v in fields.items()}})


def latest_briefing(db: Database) -> dict | None:
    """가장 최근 날짜의 브리핑. error 같은 내부 필드는 빼고 돌려준다."""
    return db.briefings.find_one({}, _BRIEFING_PUBLIC, sort=[("date", DESCENDING)])


def get_briefing(db: Database, date_iso: str) -> dict | None:
    """그날 브리핑. 없으면 None."""
    return db.briefings.find_one({"date": date_iso}, _BRIEFING_PUBLIC)


def list_briefings(db: Database, limit: int, before: str | None = None) -> list[dict]:
    """최신순 목록. before(YYYY-MM-DD)를 주면 그날보다 앞선 것만 (무한 스크롤의 다음 쪽)."""
    fields = {"_id": 0, "date": 1, "title": 1, "status": 1, "content.summary": 1}
    quote_fields = {f"quotes.{key}": 1 for key in ("ticker", "name", "change_pct")}
    query = {"date": {"$lt": before}} if before else {}
    cursor = db.briefings.find(query, fields | quote_fields).sort("date", DESCENDING).limit(limit)
    return [
        {
            "date": doc["date"],
            "title": doc["title"],
            "status": doc["status"],
            "headline": ((doc.get("content") or {}).get("summary") or [None])[0],
            "market": [q for t in LIST_TICKERS for q in doc.get("quotes", []) if q.get("ticker") == t],
        }
        for doc in cursor
    ]


def study_notes(db: Database, limit: int) -> list[dict]:
    """공부 탭의 테마 노트·오답 노트용: 공부 항목이 있는 최근 브리핑의 날짜·필기 개념·퀴즈 (최신순)."""
    fields = {"_id": 0, "date": 1, "content.concepts": 1, "content.quiz": 1}
    query = {"content.concepts.0": {"$exists": True}}
    cursor = db.briefings.find(query, fields).sort("date", DESCENDING).limit(limit)
    return [
        {"date": doc["date"], "concepts": doc["content"]["concepts"], "quiz": doc["content"].get("quiz", [])}
        for doc in cursor
    ]


def briefing_range(db: Database) -> dict:
    """쌓인 브리핑 수와 처음·마지막 날짜. 날짜 고르기의 범위로 쓴다."""
    first = db.briefings.find_one({}, {"date": 1}, sort=[("date", ASCENDING)])
    last = db.briefings.find_one({}, {"date": 1}, sort=[("date", DESCENDING)])
    return {
        "count": db.briefings.count_documents({}),
        "first": first["date"] if first else None,
        "last": last["date"] if last else None,
    }


def nearest_briefings(db: Database, date_iso: str) -> dict:
    """그날 브리핑이 있는지(exact)와, 없을 때(주말·휴일) 쓸 바로 앞·뒤 날짜."""
    before = db.briefings.find_one({"date": {"$lt": date_iso}}, {"date": 1}, sort=[("date", DESCENDING)])
    after = db.briefings.find_one({"date": {"$gt": date_iso}}, {"date": 1}, sort=[("date", ASCENDING)])
    return {
        "exact": db.briefings.count_documents({"date": date_iso}, limit=1) > 0,
        "before": before["date"] if before else None,
        "after": after["date"] if after else None,
    }


def quote_history(db: Database, ticker: str, days: int) -> list[dict]:
    """한 지표의 최근 days 거래일 시세를 오래된 순으로 (그래프용)."""
    cursor = (
        db.quotes.find({"ticker": ticker}, {"_id": 0, "collected_at": 0})
        .sort("trade_date", DESCENDING)
        .limit(days)
    )
    return list(reversed(list(cursor)))


def add_push_subscription(db: Database, subscription: dict, user_agent: str | None, now: datetime) -> bool:
    """새로 등록했으면 True, 이미 있던 기기면 키만 갱신하고 False. 상한을 넘으면 ValueError."""
    endpoint = subscription["endpoint"]
    if db.push_subscriptions.count_documents({"endpoint": endpoint}, limit=1):
        db.push_subscriptions.update_one(
            {"endpoint": endpoint}, {"$set": {"keys": subscription["keys"], "updated_at": now}}
        )
        return False
    if db.push_subscriptions.count_documents({}) >= MAX_PUSH_SUBSCRIPTIONS:
        raise ValueError("등록된 기기가 너무 많습니다.")
    try:
        db.push_subscriptions.insert_one(
            {
                "endpoint": endpoint,
                "keys": subscription["keys"],
                "user_agent": (user_agent or "")[:300],
                "created_at": now,
                "updated_at": now,
            }
        )
    except DuplicateKeyError:
        return False
    return True


def remove_push_subscription(db: Database, endpoint: str) -> bool:
    """기기 등록을 지운다. 지운 것이 있으면 True."""
    return db.push_subscriptions.delete_one({"endpoint": endpoint}).deleted_count > 0


def get_push_subscription(db: Database, endpoint: str) -> dict | None:
    """endpoint 로 등록된 기기 하나. 없으면 None."""
    return db.push_subscriptions.find_one({"endpoint": endpoint}, {"_id": 0})


def all_push_subscriptions(db: Database) -> list[dict]:
    """알림을 보낼 모든 기기."""
    return list(db.push_subscriptions.find({}, {"_id": 0}))


# ── 히트맵 · 일정 · 긴급 이슈 ─────────────────────────────


def save_market_map(db: Database, market_map: dict, now: datetime) -> None:
    """히트맵을 (index, trade_date) 기준으로 통째로 덮어쓴다."""
    db.market_maps.replace_one(
        {"index": market_map["index"], "trade_date": market_map["trade_date"]},
        {**market_map, "collected_at": now},
        upsert=True,
    )


def latest_market_map(db: Database, index: str = "NDX") -> dict | None:
    """가장 최근 거래일 히트맵."""
    return db.market_maps.find_one({"index": index}, {"_id": 0}, sort=[("trade_date", DESCENDING)])


def save_sentiment(db: Database, sentiment: dict, now: datetime) -> None:
    """시장 심리를 (index, date) 기준으로 통째로 덮어쓴다. 같은 날 다시 받아도 한 건이다."""
    db.sentiment.replace_one(
        {"index": sentiment["index"], "date": sentiment["date"]},
        {**sentiment, "collected_at": now},
        upsert=True,
    )


def latest_sentiment(db: Database, index: str = "fear_greed") -> dict | None:
    """가장 최근 날짜의 시장 심리."""
    return db.sentiment.find_one({"index": index}, {"_id": 0, "collected_at": 0}, sort=[("date", DESCENDING)])


def upsert_events(db: Database, events: list[dict], now: datetime) -> None:
    """같은 key 는 덮어쓴다. 이미 보낸 하루 전 알림 기록(reminded_for)은 남긴다."""
    for event in events:
        db.events.update_one({"key": event["key"]}, {"$set": {**event, "updated_at": now}}, upsert=True)


def upcoming_events(db: Database, from_date: str, to_date: str) -> list[dict]:
    """from_date~to_date 사이 일정을 날짜·시각순으로. 알림 기록(reminded_for)은 빼고 돌려준다."""
    query = {"date": {"$gte": from_date, "$lte": to_date}}
    return list(
        db.events.find(query, {"_id": 0, "reminded_for": 0}).sort([("date", ASCENDING), ("at", ASCENDING)])
    )


def events_to_remind(db: Database, day: str) -> list[dict]:
    """그날 일정 가운데 아직 하루 전 알림을 보내지 않은 것."""
    return list(db.events.find({"date": day, "reminded_for": {"$ne": day}}, {"_id": 0}))


def mark_reminded(db: Database, keys: list[str], day: str) -> None:
    """하루 전 알림을 보냈다고 적어 둔다. 같은 날 다시 돌아도 또 알리지 않는다."""
    db.events.update_many({"key": {"$in": keys}}, {"$set": {"reminded_for": day}})


def unseen_links(db: Database, links: list[str], now: datetime) -> list[str]:
    """처음 보는 기사 링크만 돌려주고, 모두 본 것으로 적어 둔다."""
    seen = {d["link"] for d in db.watch_seen.find({"link": {"$in": links}}, {"link": 1})}
    fresh = [link for link in dict.fromkeys(links) if link not in seen]
    if fresh:
        db.watch_seen.insert_many([{"link": link, "seen_at": now} for link in fresh], ordered=False)
    return fresh


def watch_started(db: Database) -> bool:
    """감시를 한 번이라도 돌린 적이 있는지. 처음에는 쌓여 있던 기사로 알림을 보내지 않으려고 쓴다."""
    return db.watch_seen.count_documents({}, limit=1) > 0


def save_alert(db: Database, alert: dict) -> bool:
    """긴급 이슈를 저장한다. 이미 있는 링크면 False 라서 같은 기사를 두 번 알리지 않는다."""
    try:
        db.alerts.insert_one(dict(alert))
        return True
    except DuplicateKeyError:
        return False


def recent_alerts(db: Database, limit: int, since: datetime | None = None) -> list[dict]:
    """최근 긴급 이슈를 최신순으로 limit 개. since 를 주면 그 뒤 것만."""
    query = {"created_at": {"$gte": since}} if since else {}
    return list(db.alerts.find(query, {"_id": 0}).sort("created_at", DESCENDING).limit(limit))
