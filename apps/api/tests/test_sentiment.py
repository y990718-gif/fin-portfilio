"""시장 심리(CNN 공포·탐욕 지수) 수집·저장·API 시험."""

from __future__ import annotations

from datetime import UTC, datetime

import requests

from morning_brief import store
from morning_brief.collect import sentiment

NOW = datetime(2026, 11, 29, 9, 0, tzinfo=UTC)

# CNN 실제 응답(2026-11-27)을 줄인 것. 세부 지표의 긴 data 배열은 뺐다
CNN = {
    "fear_and_greed": {
        "score": 24.8857142857143,
        "rating": "extreme fear",
        "timestamp": "2026-11-27T23:59:59+00:00",
        "previous_close": 15.5967450271248,
        "previous_1_week": 18.5873840445269,
        "previous_1_month": 32.8857142857143,
        "previous_1_year": 17.657142857142862,
    },
    "fear_and_greed_historical": {
        "data": [
            {"x": 1795478400000.0, "y": 10.9613019891501, "rating": "extreme fear"},
            {"x": 1795564800000.0, "y": 20.9142857142857, "rating": "extreme fear"},
            {"x": 1795737600000.0, "y": 24.8857142857143, "rating": "extreme fear"},
            {"x": 1795823999000.0, "y": 24.8857142857143, "rating": "extreme fear"},
        ]
    },
    "market_momentum_sp500": {"score": 8.2, "rating": "extreme fear"},
    "stock_price_strength": {"score": 28.8, "rating": "fear"},
    "stock_price_breadth": {"score": 29.6, "rating": "fear"},
    "put_call_options": {"score": 19, "rating": "extreme fear"},
    "market_volatility_vix": {"score": 50, "rating": "neutral"},
    "junk_bond_demand": {"score": 19.2, "rating": "extreme fear"},
    "safe_haven_demand": {"score": 19.4, "rating": "extreme fear"},
}


class FakeResponse:
    def __init__(self, data, status=200):
        self.data, self.status = data, status

    def raise_for_status(self):
        if self.status >= 400:
            raise requests.HTTPError(f"{self.status}")

    def json(self):
        return self.data


class FakeSession:
    def __init__(self, response):
        self.response, self.calls = response, []

    def get(self, url, **kwargs):
        self.calls.append((url, kwargs))
        return self.response


def test_CNN_응답을_한국어_등급과_반올림한_점수로_바꾼다():
    doc = sentiment.parse(CNN)

    assert doc["date"] == "2026-11-27"
    assert (doc["score"], doc["rating"]) == (24.9, "극단적 공포")
    assert (doc["previous_close"], doc["week_ago"], doc["month_ago"], doc["year_ago"]) == (
        15.6,
        18.6,
        32.9,
        17.7,
    )
    assert [c["name"] for c in doc["components"]] == [
        "주가 모멘텀",
        "주가 강도",
        "주가 폭",
        "풋·콜 옵션",
        "시장 변동성",
        "정크본드 수요",
        "안전자산 수요",
    ]
    assert doc["components"][4]["rating"] == "중립"


def test_추이는_날짜마다_한_점만_남긴다():
    history = sentiment.parse(CNN)["history"]

    # 11월 27일이 두 번 찍혀 있어도 한 점
    assert [p["date"] for p in history] == ["2026-11-24", "2026-11-25", "2026-11-27"]


def test_브라우저_머리글로_시작일을_넣어_부른다():
    session = FakeSession(FakeResponse(CNN))

    doc = sentiment.fetch_fear_greed(session, today=NOW)

    url, kwargs = session.calls[0]
    assert url.endswith("/graphdata/2026-09-30")
    assert "Mozilla" in kwargs["headers"]["User-Agent"] and kwargs["headers"]["Referer"]
    assert doc["score"] == 24.9


def test_막히면_None_을_돌려주고_멈추지_않는다():
    assert sentiment.fetch_fear_greed(FakeSession(FakeResponse({}, status=418)), today=NOW) is None


def test_같은_날은_덮어쓰고_API_는_가장_최근_날을_준다(db, client):
    first = sentiment.parse(CNN)
    store.save_sentiment(db, {**first, "date": "2026-11-26", "score": 15.6}, NOW)
    store.save_sentiment(db, first, NOW)
    store.save_sentiment(db, {**first, "score": 25.0}, NOW)

    assert db.sentiment.count_documents({}) == 2
    body = client.get("/api/sentiment/latest").json()
    assert (body["date"], body["score"]) == ("2026-11-27", 25.0)
    assert "collected_at" not in body


def test_시장_심리가_없으면_404(client):
    assert client.get("/api/sentiment/latest").status_code == 404
