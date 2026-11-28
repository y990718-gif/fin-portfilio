"""나스닥 100 히트맵 데이터: 구성 종목의 시가총액·등락률·업종 (Nasdaq 공식 API).

구성 종목과 등락률은 nasdaq100 목록에서, 업종은 전체 종목 스크리너에서 가져와 합친다.
숫자는 받은 그대로 저장하고 화면이 칸 크기(시가총액)와 색(등락률)으로 그린다. 실패하면 None.
"""

from __future__ import annotations

import re
from datetime import datetime

import requests

LIST_URL = "https://api.nasdaq.com/api/quote/list-type/nasdaq100"
SCREENER_URL = "https://api.nasdaq.com/api/screener/stocks?tableonly=true&limit=10000&download=true"
# 브라우저 같은 머리말이 없으면 응답하지 않는다
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 "
    "(KHTML, like Gecko) Version/18.0 Safari/605.1.15",
    "Accept": "application/json",
}
TIMEOUT = 30

# Nasdaq 업종 분류 → 화면 표기
SECTORS = {
    "Technology": "기술",
    "Telecommunications": "통신",
    "Consumer Discretionary": "경기소비재",
    "Consumer Staples": "필수소비재",
    "Health Care": "헬스케어",
    "Industrials": "산업재",
    "Finance": "금융",
    "Energy": "에너지",
    "Utilities": "유틸리티",
    "Basic Materials": "소재",
    "Real Estate": "부동산",
}

# 회사 이름은 첫 쉼표나 법인 형태·주식 종류 꼬리 앞까지만 쓴다 ('Cisco Systems, Inc. Common Stock (DE)' → 'Cisco Systems')
_NAME_CUT = re.compile(
    r",| (?:Inc|Incorporated|Corporation|Corp|Holdings?|PLC|plc|Ltd|N\.V\.|Common|Class [A-C]|Ordinary|"
    r"New York|American Depositary)\b| \("
)


def _number(text: str | None) -> float | None:
    """'$358.54' · '5,210,368,534,280' · '+0.83%' → 숫자. 비었거나 'N/A' 면 None."""
    cleaned = re.sub(r"[$,%+\s]", "", text or "")
    try:
        return float(cleaned)
    except ValueError:
        return None


def short_name(name: str) -> str:
    """'Apple Inc. Common Stock' → 'Apple'. 지나치게 줄어들면 원래 이름을 쓴다."""
    trimmed = _NAME_CUT.split(name, maxsplit=1)[0].strip()
    return trimmed or name


def parse_trade_date(as_of: str | None) -> str | None:
    """'Nov 27, 2026' → '2026-11-27' (현지 거래일)."""
    for fmt in ("%b %d, %Y", "%B %d, %Y"):
        try:
            return datetime.strptime((as_of or "").strip(), fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return None


def fetch_nasdaq100(session: requests.Session | None = None) -> dict | None:
    """나스닥 100 구성 종목에 업종을 붙여 히트맵 문서로 만든다. 목록을 못 받거나 쓸 종목이 없으면 None."""
    session = session or requests.Session()
    try:
        listing = session.get(LIST_URL, headers=HEADERS, timeout=TIMEOUT).json()["data"]
        rows = listing["data"]["rows"]
        trade_date = parse_trade_date(listing.get("date") or listing.get("asOf"))
    except Exception as e:
        print(f"[heatmap] 나스닥 100 목록 실패: {e}")
        return None

    sectors: dict[str, str] = {}
    try:
        screener = session.get(SCREENER_URL, headers=HEADERS, timeout=TIMEOUT).json()["data"]["rows"]
        sectors = {r["symbol"]: r.get("sector") or "" for r in screener}
    except Exception as e:  # 업종이 없어도 칸은 그린다 (모두 '기타')
        print(f"[heatmap] 업종 정보 실패: {e}")

    items = []
    for row in rows:
        cap, pct = _number(row.get("marketCap")), _number(row.get("percentageChange"))
        if not cap or pct is None:
            continue
        sector = sectors.get(row["symbol"], "")
        items.append(
            {
                "symbol": row["symbol"],
                "name": short_name(row.get("companyName", row["symbol"])),
                "sector": SECTORS.get(sector, "기타"),
                "market_cap": cap,
                "price": _number(row.get("lastSalePrice")),
                "change": _number(row.get("netChange")),
                "change_pct": pct,
            }
        )
    if not items or not trade_date:
        print(f"[heatmap] 쓸 수 있는 종목이 없음 (종목 {len(items)}, 거래일 {trade_date})")
        return None
    print(f"[heatmap] 나스닥 100 {len(items)}종목 ({trade_date})")
    return {"index": "NDX", "trade_date": trade_date, "items": items}
