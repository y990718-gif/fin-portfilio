"""나스닥 100 히트맵 수집 시험."""

from __future__ import annotations

from morning_brief.collect import heatmap


class FakeResponse:
    def __init__(self, data):
        self.data = data

    def json(self):
        return self.data


class FakeSession:
    def __init__(self, listing, screener):
        self.pages = {heatmap.LIST_URL: listing, heatmap.SCREENER_URL: screener}

    def get(self, url, **kwargs):
        page = self.pages[url]
        if isinstance(page, Exception):
            raise page
        return FakeResponse(page)


LISTING = {
    "data": {
        "date": "Nov 27, 2026",
        "data": {
            "rows": [
                {
                    "symbol": "AAPL",
                    "companyName": "Apple Inc. Common Stock",
                    "marketCap": "5,210,368,534,280",
                    "lastSalePrice": "$358.54",
                    "netChange": "$2.96",
                    "percentageChange": "+0.83%",
                },
                {
                    "symbol": "CSCO",
                    "companyName": "Cisco Systems, Inc. Common Stock (DE)",
                    "marketCap": "300,000,000,000",
                    "lastSalePrice": "$75.10",
                    "netChange": "-0.50",
                    "percentageChange": "-0.66%",
                },
                {"symbol": "XXX", "companyName": "빈 값", "marketCap": "N/A", "percentageChange": "UNCH"},
            ]
        },
    }
}
SCREENER = {
    "data": {
        "rows": [
            {"symbol": "AAPL", "sector": "Technology"},
            {"symbol": "CSCO", "sector": "Telecommunications"},
        ]
    }
}


def test_시가총액_등락률_업종을_합쳐_정리한다():
    result = heatmap.fetch_nasdaq100(FakeSession(LISTING, SCREENER))

    assert result["index"] == "NDX" and result["trade_date"] == "2026-11-27"
    apple, cisco = result["items"]  # 숫자가 없는 종목은 뺀다
    assert apple == {
        "symbol": "AAPL",
        "name": "Apple",
        "sector": "기술",
        "market_cap": 5210368534280.0,
        "price": 358.54,
        "change": 2.96,
        "change_pct": 0.83,
    }
    assert cisco["name"] == "Cisco Systems" and cisco["sector"] == "통신" and cisco["change_pct"] == -0.66


def test_업종을_못_받아도_칸은_그리고_목록을_못_받으면_None():
    no_sector = heatmap.fetch_nasdaq100(FakeSession(LISTING, ConnectionError("down")))
    assert {i["sector"] for i in no_sector["items"]} == {"기타"}
    assert heatmap.fetch_nasdaq100(FakeSession(ConnectionError("down"), SCREENER)) is None
