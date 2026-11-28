"""일정: FOMC 금리 결정·한국은행 금통위·관심 기업 실적 발표.

날짜는 AI 가 만들지 않는다. 중앙은행 회의는 공식 일정표를 옮겨 적고, 실적 발표일은 Yahoo Finance 예정일을 매일 받는다.
새해 일정이 공개되면 아래 목록에 이어서 적는다.
"""

from __future__ import annotations

from datetime import date, datetime, time
from zoneinfo import ZoneInfo

import yfinance as yf

from ..config import KST

NEW_YORK = ZoneInfo("America/New_York")

# 연준 FOMC 정례회의 둘째 날(성명 발표일). 발표는 현지 오후 2시
# 출처: https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm (2026-11-29 확인)
FOMC_DECISION_DAYS = [
    "2026-01-28", "2026-03-18", "2026-04-29", "2026-06-17", "2026-07-29", "2026-09-16", "2026-10-28", "2026-12-09",
    "2027-01-27", "2027-03-17", "2027-04-28", "2027-06-09", "2027-07-28", "2027-09-15", "2027-10-27", "2027-11-17",
]  # fmt: skip

# 한국은행 금융통화위원회 통화정책방향 결정회의. 결정은 보통 오전 10시 전후 발표
# 출처: https://www.bok.or.kr/portal/singl/crncyPolicyDrcMtg/listYear.do?mtgSe=A&menuNo=200755 (2026-11-29 확인, 2027 년은 미공개)
BOK_DECISION_DAYS = [
    "2026-01-15", "2026-02-26", "2026-04-10", "2026-05-28", "2026-07-16", "2026-08-27", "2026-10-22", "2026-11-26",
]  # fmt: skip

# 실적 발표를 챙길 기업 (야후 티커, 화면 이름). 은행 취업 준비에 맞춰 금융지주를 넣었다
WATCHLIST = [
    ("005930.KS", "삼성전자"),
    ("000660.KS", "SK하이닉스"),
    ("105560.KS", "KB금융"),
    ("055550.KS", "신한지주"),
    ("086790.KS", "하나금융지주"),
    ("316140.KS", "우리금융지주"),
    ("NVDA", "엔비디아"),
    ("AAPL", "애플"),
    ("MSFT", "마이크로소프트"),
    ("GOOGL", "알파벳"),
    ("AMZN", "아마존"),
    ("META", "메타"),
    ("TSLA", "테슬라"),
]


def _time_label(at: datetime) -> str:
    """한국 시간 → '오전 10시' · '새벽 4시' · '오후 2시 30분'."""
    hour, minute = at.hour, at.minute
    part = "새벽" if hour < 6 else "오전" if hour < 12 else "오후" if hour < 18 else "밤"
    shown = hour if hour <= 12 else hour - 12
    return f"{part} {shown}시" + (f" {minute}분" if minute else "")


def central_bank_events() -> list[dict]:
    """공식 일정표의 FOMC·금통위 결정일. FOMC 는 현지 오후 2시를 한국 시간으로 바꿔 날짜가 하루 밀린다."""
    events = []
    for day in FOMC_DECISION_DAYS:
        at = datetime.combine(date.fromisoformat(day), time(14, 0), NEW_YORK).astimezone(KST)
        events.append(
            {
                "key": f"fomc:{day}",
                "kind": "fomc",
                "title": "연준 FOMC 금리 결정",
                "date": at.strftime("%Y-%m-%d"),
                "at": at,
                "time_label": _time_label(at),
                "note": "미국 기준금리 발표 (현지 오후 2시)",
                "source": "federalreserve.gov",
                "estimated": False,
            }
        )
    for day in BOK_DECISION_DAYS:
        events.append(
            {
                "key": f"bok:{day}",
                "kind": "bok",
                "title": "한국은행 금통위 기준금리 결정",
                "date": day,
                "at": None,
                "time_label": "오전 (보통 10시 전후)",
                "note": "통화정책방향 결정회의",
                "source": "bok.or.kr",
                "estimated": False,
            }
        )
    return events


def earnings_events(today: date) -> list[dict]:
    """관심 기업의 다음 실적 발표 예정일. 한 기업 실패는 건너뛴다."""
    events = []
    for ticker, name in WATCHLIST:
        try:
            calendar = yf.Ticker(ticker).calendar
            days = [d for d in (calendar or {}).get("Earnings Date") or [] if isinstance(d, date)]
        except Exception as e:
            print(f"[events] {name} 실적 일정 실패: {e}")
            continue
        upcoming = sorted(d for d in days if d >= today)
        if not upcoming:
            continue
        day = upcoming[0]
        events.append(
            {
                # 기업마다 다가오는 한 건만 둔다. 날짜가 바뀌면 같은 key 로 덮어쓴다
                "key": f"earnings:{ticker}",
                "kind": "earnings",
                "title": f"{name} 실적 발표",
                "date": day.isoformat(),
                "at": None,
                "time_label": ""
                if ticker.endswith(".KS")
                else "현지 장 마감 뒤가 많음 (한국은 다음 날 아침)",
                "note": "예정일 범위 중 첫날" if len(days) > 1 else "예정일 (회사 사정으로 바뀔 수 있음)",
                "ticker": ticker,
                "company": name,
                "source": "Yahoo Finance",
                # 날짜가 범위로 오면 아직 확정 전이다
                "estimated": len(days) > 1,
            }
        )
    print(f"[events] 실적 일정 {len(events)}건")
    return events
