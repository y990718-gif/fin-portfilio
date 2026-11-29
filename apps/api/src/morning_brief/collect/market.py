"""증시·대표 종목·환율·금리·원자재·변동성(VIX) 시세 수집 (Yahoo Finance, yfinance)."""

from __future__ import annotations

from dataclasses import dataclass

import yfinance as yf

# (그룹, 표시 이름, 야후 파이낸스 티커, 소수점 자릿수)
TICKERS = [
    ("증시", "코스피", "^KS11", 2),
    ("증시", "코스닥", "^KQ11", 2),
    # 국내 대표 종목: 관심이 가장 많이 몰리는 두 종목. 원 단위라 소수점 없음
    ("증시", "삼성전자", "005930.KS", 0),
    ("증시", "SK하이닉스", "000660.KS", 0),
    ("증시", "S&P 500", "^GSPC", 2),
    ("증시", "나스닥", "^IXIC", 2),
    ("증시", "다우존스", "^DJI", 2),
    ("증시", "닛케이 225", "^N225", 2),
    ("증시", "상하이종합", "000001.SS", 2),
    ("환율", "원/달러", "KRW=X", 2),
    ("환율", "원/100엔", "JPYKRW=X", 2),  # 아래에서 100을 곱함
    ("환율", "원/유로", "EURKRW=X", 2),
    ("환율", "원/위안", "KRWCNY=X", 2),  # 위안/원 값을 뒤집어 씀
    ("환율", "달러인덱스", "DX-Y.NYB", 2),
    ("금리·원자재", "미 국채 10년(%)", "^TNX", 3),
    ("금리·원자재", "WTI 유가($)", "CL=F", 2),
    ("금리·원자재", "금($/oz)", "GC=F", 1),
    # 시장 심리: S&P 500 옵션으로 잰 앞으로 30일 변동성 기대치. 공포·탐욕 지수는 collect/sentiment.py
    ("심리", "VIX", "^VIX", 2),
]


@dataclass
class Quote:
    group: str
    name: str
    ticker: str
    price: float
    prev: float
    date: str  # 마지막 거래일 (YYYY-MM-DD)
    digits: int

    @property
    def change(self) -> float:
        return self.price - self.prev

    @property
    def change_pct(self) -> float:
        return self.change / self.prev * 100 if self.prev else 0.0

    def fmt(self, value: float) -> str:
        return f"{value:,.{self.digits}f}"

    def line(self) -> str:
        arrow = "▲" if self.change > 0 else "▼" if self.change < 0 else "–"
        return (
            f"{self.name}: {self.fmt(self.price)} "
            f"({arrow}{self.fmt(abs(self.change))}, {self.change_pct:+.2f}%) [{self.date}]"
        )

    def to_doc(self) -> dict:
        """MongoDB 와 API 응답에 쓰는 형태."""
        return {
            "group": self.group,
            "name": self.name,
            "ticker": self.ticker,
            "price": self.price,
            "prev": self.prev,
            "change": self.change,
            "change_pct": self.change_pct,
            "trade_date": self.date,
            "digits": self.digits,
        }


def _to_display(ticker: str, value: float) -> float:
    """야후 값을 화면 단위로 바꾼다. 엔은 100엔당 원, 위안은 원/위안 값을 뒤집어 1위안당 원으로."""
    if ticker == "JPYKRW=X":
        return value * 100
    if ticker == "KRWCNY=X":
        return 1 / value
    return value


def _closes(ticker: str, period: str):
    """종가만 날짜순으로. 휴장일·빈 값은 빠진다."""
    return yf.Ticker(ticker).history(period=period, auto_adjust=False)["Close"].dropna()


def fetch_quotes() -> list[Quote]:
    """TICKERS 의 최근 10일 기록에서 마지막 두 종가로 전일 대비를 낸다. 실패하거나 기록이 모자란 지표는 건너뛴다."""
    quotes = []
    for group, name, ticker, digits in TICKERS:
        try:
            closes = _closes(ticker, "10d")
            if len(closes) < 2:
                print(f"[market] {ticker}: 데이터 부족, 건너뜀")
                continue
            price = _to_display(ticker, float(closes.iloc[-1]))
            prev = _to_display(ticker, float(closes.iloc[-2]))
            quotes.append(
                Quote(group, name, ticker, price, prev, closes.index[-1].strftime("%Y-%m-%d"), digits)
            )
        except Exception as e:  # 한 종목 실패가 전체 보고서를 막지 않도록
            print(f"[market] {ticker} 실패: {e}")
    return quotes


def fetch_history(days: int = 40, tickers: list[str] | None = None) -> list[Quote]:
    """지표별 지난 days 거래일 종가를 하루씩 Quote 로. 새로 넣은 지표의 추이 그래프를 바로 채울 때 쓴다.

    매일 아침 수집은 그날 하나만 쌓으므로, 이 값이 없으면 새 지표는 그래프가 다 차기까지 한 달쯤 걸린다.
    """
    quotes = []
    for group, name, ticker, digits in TICKERS:
        if tickers and ticker not in tickers:
            continue
        try:
            # 3개월이면 휴장일을 빼도 60거래일쯤 된다. 전일 대비를 내려고 하루를 더 읽는다
            closes = _closes(ticker, "3mo").iloc[-(days + 1) :]
        except Exception as e:  # 한 지표 실패가 나머지를 막지 않도록
            print(f"[market] {ticker} 기록 실패: {e}")
            continue
        values = [_to_display(ticker, float(v)) for v in closes]
        for i in range(1, len(values)):
            date = closes.index[i].strftime("%Y-%m-%d")
            quotes.append(Quote(group, name, ticker, values[i], values[i - 1], date, digits))
    return quotes
