"""일정 수집·하루 전 알림과 긴급 이슈 감시 시험."""

from __future__ import annotations

from dataclasses import replace
from datetime import date, datetime, timedelta
from types import SimpleNamespace

import pytest

from morning_brief import issues, store
from morning_brief.collect import events
from morning_brief.collect.news import Article
from morning_brief.config import KST

NOW = datetime(2026, 12, 8, 8, 0, tzinfo=KST)


def test_FOMC_발표_시각을_한국_시간으로_바꾼다():
    fomc = {e["key"]: e for e in events.central_bank_events()}
    winter = fomc["fomc:2026-12-09"]  # 미국 동부 표준시: 오후 2시 = 한국 다음 날 새벽 4시
    assert winter["date"] == "2026-12-10" and winter["time_label"] == "새벽 4시"
    summer = fomc["fomc:2026-07-29"]  # 서머타임: 한국 새벽 3시
    assert summer["date"] == "2026-07-30" and summer["time_label"] == "새벽 3시"


def test_실적_예정일은_다가오는_첫날만_쓰고_범위면_추정으로_표시한다(monkeypatch):
    calendars = {
        "005930.KS": {"Earnings Date": [date(2027, 1, 27)]},
        "NVDA": {"Earnings Date": [date(2027, 2, 24), date(2027, 2, 28)]},
        "AAPL": {"Earnings Date": [date(2026, 10, 30)]},  # 지난 날짜는 뺀다
    }

    def ticker(symbol):
        if symbol == "MSFT":
            raise ConnectionError("yahoo down")
        return SimpleNamespace(calendar=calendars.get(symbol, {}))

    monkeypatch.setattr(events.yf, "Ticker", ticker)
    found = {e["key"]: e for e in events.earnings_events(date(2026, 12, 8))}

    assert set(found) == {"earnings:005930.KS", "earnings:NVDA"}
    assert (
        found["earnings:005930.KS"]["title"] == "삼성전자 실적 발표"
        and not found["earnings:005930.KS"]["estimated"]
    )
    assert found["earnings:NVDA"]["date"] == "2027-02-24" and found["earnings:NVDA"]["estimated"]


@pytest.fixture
def no_refresh(monkeypatch):
    monkeypatch.setattr(issues, "refresh_events", lambda _db, _now: None)


def test_내일_일정을_한_번만_알린다(db, settings, monkeypatch, no_refresh):
    store.upsert_events(db, events.central_bank_events(), NOW)
    sent = []
    monkeypatch.setattr(issues.push, "broadcast", lambda _db, _s, payload: sent.append(payload) or {})

    first = issues.remind_tomorrow(settings, db, datetime(2026, 12, 9, 8, 0, tzinfo=KST))
    again = issues.remind_tomorrow(settings, db, datetime(2026, 12, 9, 8, 0, tzinfo=KST))

    assert [e["key"] for e in first] == ["fomc:2026-12-09"] and again == []
    assert sent == [{"title": "내일 일정", "body": "연준 FOMC 금리 결정 · 새벽 4시", "url": "/issues"}]


def _article(n: int, hours_ago: float) -> Article:
    return Article(
        "연합뉴스 경제", f"기사 {n}", f"https://example.com/{n}", "요약", NOW - timedelta(hours=hours_ago)
    )


class FakeResponses:
    def __init__(self, picks):
        self.picks = picks
        self.calls = []

    def parse(self, **kwargs):
        self.calls.append(kwargs)
        return SimpleNamespace(output_parsed=issues.UrgentPicks(picks=self.picks), status="completed")


def _client(picks):
    return SimpleNamespace(responses=FakeResponses(picks))


def test_긴급_이슈는_처음엔_알리지_않고_새_기사만_골라_알린다(db, settings, monkeypatch):
    keyed = replace(settings, openai_api_key="sk-test")
    sent = []
    monkeypatch.setattr(issues.push, "broadcast", lambda _db, _s, payload: sent.append(payload) or {})
    monkeypatch.setattr(issues, "fetch_news", lambda: [_article(1, 1), _article(2, 1)])
    client = _client([])

    assert issues.run_watch(keyed, db, now=NOW, client=client) == []
    assert client.responses.calls == []  # 처음엔 본 것으로만 적는다

    pick = issues.UrgentPick(
        article_id=1, headline="젠슨 황 엔비디아 CEO 사임", why="AI 주 변동성", category="인사"
    )
    client = _client([pick, issues.UrgentPick(article_id=9, headline="없는 번호", why="-", category="실적")])
    monkeypatch.setattr(issues, "fetch_news", lambda: [_article(1, 1), _article(3, 0.5), _article(4, 5)])
    alerts = issues.run_watch(keyed, db, now=NOW, client=client)

    # 새 기사는 3번뿐(1번은 이미 봄, 4번은 오래됨). GPT 에는 3번만 보이고 1번째로 고른 것이 알림이 된다
    assert "1. (연합뉴스 경제) 기사 3" in client.responses.calls[0]["input"]
    assert "기사 4" not in client.responses.calls[0]["input"]
    assert [a["link"] for a in alerts] == ["https://example.com/3"]
    assert sent == [{"title": "긴급 · 인사", "body": "젠슨 황 엔비디아 CEO 사임", "url": "/issues"}]

    # 다음 회차: 새 기사가 없으면 GPT 를 부르지 않고, 이미 알린 이슈는 다음 질문에 넘긴다
    client = _client([])
    assert issues.run_watch(keyed, db, now=NOW + timedelta(hours=1), client=client) == []
    assert client.responses.calls == []
    monkeypatch.setattr(issues, "fetch_news", lambda: [_article(5, 0.2)])
    issues.run_watch(keyed, db, now=NOW + timedelta(hours=1), client=client)
    assert "- 젠슨 황 엔비디아 CEO 사임" in client.responses.calls[0]["input"]


def test_API키가_없으면_새_기사가_있어도_GPT를_부르지_않는다(db, settings, monkeypatch):
    monkeypatch.setattr(issues, "fetch_news", lambda: [_article(1, 1)])
    issues.run_watch(settings, db, now=NOW)
    monkeypatch.setattr(issues, "fetch_news", lambda: [_article(2, 1)])
    assert issues.run_watch(settings, db, now=NOW) == []
    assert db.alerts.count_documents({}) == 0
    assert db.watch_seen.count_documents({}) == 2
    assert isinstance(db.watch_seen.find_one()["seen_at"], datetime)
