"""시장 심리: CNN 공포·탐욕 지수(미국 증시 기준 0~100)와 세부 지표 7개.

CNN 화면이 쓰는 비공식 주소라 브라우저처럼 머리글을 보내야 받을 수 있고, 언제든 막힐 수 있다.
실패하면 None 을 돌려주고 브리핑은 그대로 만든다. VIX 는 시세(collect/market.py)로 따로 모은다.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import requests

URL = "https://production.dataviz.cnn.io/index/fearandgreed/graphdata/{start}"
# 머리글 없이 부르면 418 로 막힌다 (2026-11 확인)
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
    "Accept": "application/json, text/plain, */*",
    "Referer": "https://www.cnn.com/markets/fear-and-greed",
    "Origin": "https://www.cnn.com",
}
# 추이 그래프에 쓸 날 수. 주소에 시작일을 넣어 이만큼만 받는다
HISTORY_DAYS = 60

RATINGS = {
    "extreme fear": "극단적 공포",
    "fear": "공포",
    "neutral": "중립",
    "greed": "탐욕",
    "extreme greed": "극단적 탐욕",
}

# CNN 세부 지표 (응답 키, 화면 이름, 한 줄 설명). 순서는 CNN 화면과 같다
COMPONENTS = [
    ("market_momentum_sp500", "주가 모멘텀", "S&P 500 이 125일 평균보다 얼마나 위·아래인지"),
    ("stock_price_strength", "주가 강도", "52주 신고가 종목 수와 신저가 종목 수"),
    ("stock_price_breadth", "주가 폭", "오른 종목과 내린 종목의 거래량"),
    ("put_call_options", "풋·콜 옵션", "하락에 거는 옵션과 상승에 거는 옵션의 비율"),
    ("market_volatility_vix", "시장 변동성", "VIX 가 50일 평균보다 높은지"),
    ("junk_bond_demand", "정크본드 수요", "위험한 회사채와 안전한 국채의 금리 차이"),
    ("safe_haven_demand", "안전자산 수요", "주식과 국채의 최근 20일 수익률 차이"),
]


def _rating(value: str | None) -> str | None:
    return RATINGS.get((value or "").lower())


def _round(value) -> float | None:
    return round(float(value), 1) if value is not None else None


def parse(data: dict) -> dict:
    """CNN 응답을 저장할 문서로 바꾼다. 날짜는 미국 장 기준(UTC) 날짜다."""
    fg = data["fear_and_greed"]
    stamp = datetime.fromisoformat(fg["timestamp"]).astimezone(UTC)
    history = [
        {
            "date": datetime.fromtimestamp(point["x"] / 1000, UTC).strftime("%Y-%m-%d"),
            "score": _round(point["y"]),
        }
        for point in data.get("fear_and_greed_historical", {}).get("data", [])
    ]
    components = []
    for key, name, about in COMPONENTS:
        part = data.get(key) or {}
        if part.get("score") is None:
            continue
        components.append(
            {
                "key": key,
                "name": name,
                "about": about,
                "score": _round(part["score"]),
                "rating": _rating(part.get("rating")),
            }
        )
    return {
        "index": "fear_greed",
        "date": stamp.strftime("%Y-%m-%d"),
        "score": _round(fg["score"]),
        "rating": _rating(fg.get("rating")),
        "previous_close": _round(fg.get("previous_close")),
        "week_ago": _round(fg.get("previous_1_week")),
        "month_ago": _round(fg.get("previous_1_month")),
        "year_ago": _round(fg.get("previous_1_year")),
        "components": components,
        # 같은 날이 여러 번 찍혀 있으면 마지막 값만 남긴다
        "history": list({p["date"]: p for p in history}.values())[-HISTORY_DAYS:],
        "source": "CNN Business",
    }


def fetch_fear_greed(session: requests.Session | None = None, today: datetime | None = None) -> dict | None:
    """CNN 공포·탐욕 지수와 최근 HISTORY_DAYS 일 추이. 받지 못하면 None."""
    http = session or requests.Session()
    start = ((today or datetime.now(UTC)) - timedelta(days=HISTORY_DAYS)).strftime("%Y-%m-%d")
    try:
        response = http.get(URL.format(start=start), headers=HEADERS, timeout=20)
        response.raise_for_status()
        return parse(response.json())
    except Exception as e:  # 비공식 주소라 막히거나 모양이 바뀔 수 있다
        print(f"[sentiment] 공포·탐욕 지수 실패: {e}")
        return None
