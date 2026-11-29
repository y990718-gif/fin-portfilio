"""시세 수집(국내 대표 종목 포함)과 지난 종가 채우기 시험."""

from __future__ import annotations

from datetime import UTC, datetime

import pandas as pd

from morning_brief import store
from morning_brief.collect import market
from morning_brief.collect.market import Quote

NOW = datetime(2026, 11, 29, 9, 0, tzinfo=UTC)


class FakeTicker:
    """yf.Ticker 대신: 티커마다 정해 둔 종가를 날짜순으로 돌려준다."""

    closes: dict[str, list[float]] = {}

    def __init__(self, ticker):
        self.ticker = ticker

    def history(self, period, auto_adjust):
        values = self.closes[self.ticker]
        index = pd.date_range("2026-11-23", periods=len(values), freq="D")
        return pd.DataFrame({"Close": values}, index=index)


def _fake_yahoo(monkeypatch, closes):
    FakeTicker.closes = closes
    monkeypatch.setattr(market.yf, "Ticker", FakeTicker)


def test_삼성전자와_SK하이닉스를_국내_증시로_수집한다():
    tickers = {t[2]: t for t in market.TICKERS}
    assert tickers["005930.KS"][:2] == ("증시", "삼성전자")
    assert tickers["000660.KS"][:2] == ("증시", "SK하이닉스")
    # 원 단위 주가라 소수점 없이 보여 준다
    assert tickers["005930.KS"][3] == 0 and tickers["000660.KS"][3] == 0


def test_지난_종가는_하루씩_전일_대비를_붙이고_화면_단위로_바꾼다(monkeypatch):
    _fake_yahoo(monkeypatch, {"005930.KS": [170000, 175000, 179100], "JPYKRW=X": [8.4, 8.5, 8.41]})

    quotes = market.fetch_history(days=40, tickers=["005930.KS", "JPYKRW=X"])

    samsung = [q for q in quotes if q.ticker == "005930.KS"]
    assert [(q.date, q.prev, q.price) for q in samsung] == [
        ("2026-11-24", 170000, 175000),
        ("2026-11-25", 175000, 179100),
    ]
    yen = [q for q in quotes if q.ticker == "JPYKRW=X"]
    assert round(yen[-1].price, 2) == 841.0 and round(yen[-1].prev, 2) == 850.0


def test_지난_종가는_요청한_거래일_수만큼만_만든다(monkeypatch):
    _fake_yahoo(monkeypatch, {"000660.KS": [1, 2, 3, 4, 5, 6]})

    quotes = market.fetch_history(days=2, tickers=["000660.KS"])

    assert [q.price for q in quotes] == [5, 6]


def test_지난_종가를_채워도_아침에_수집한_값은_덮어쓰지_않는다(db):
    morning = Quote("증시", "삼성전자", "005930.KS", 179100, 175000, "2026-11-25", 0)
    store.save_quotes(db, [morning], NOW)
    backfilled = [
        Quote("증시", "삼성전자", "005930.KS", 175000, 170000, "2026-11-24", 0),
        Quote("증시", "삼성전자", "005930.KS", 999999, 175000, "2026-11-25", 0),
    ]

    added = store.insert_missing_quotes(db, backfilled, NOW)

    assert added == 1
    history = store.quote_history(db, "005930.KS", 10)
    assert [(h["trade_date"], h["price"]) for h in history] == [
        ("2026-11-24", 175000),
        ("2026-11-25", 179100),
    ]
