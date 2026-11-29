"""일정: FOMC 금리 결정·한국은행 금통위·관심 기업 실적 발표.

날짜는 AI 가 만들지 않는다. 중앙은행 회의는 공식 일정표를 옮겨 적고, 실적 발표일은 Yahoo Finance 예정일을 매일 받는다.
새해 일정이 공개되면 아래 목록에 이어서 적는다.
발표를 볼 수 있는 곳(생중계·IR 페이지)도 AI 가 고르지 않는다. 아래에 적은 공식 주소만 API 가 붙여 내보낸다(with_watch).
"""

from __future__ import annotations

from datetime import UTC, date, datetime, time, timedelta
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


# 발표를 보러 갈 공식 페이지. 주소를 바꾸면 브라우저로 열어 확인하고 확인한 날을 적는다
# FOMC 기자회견 생중계 (연준 공식, 2026-11-29 확인). 기자회견은 성명 발표 30분 뒤(현지 오후 2시 30분)
FED_LIVE_URL = "https://www.federalreserve.gov/live-broadcast.htm"
FED_PRESS_DELAY = timedelta(minutes=30)

# 한국은행 총재 기자간담회 생중계 (한국은행 공식 유튜브, 2026-11-29 확인).
# 간담회는 결정회의 날 오전 11시 10분 (한국은행 생중계 안내 "잠시 후 11시10분에 시작", 2026-10-22·11-26)
# 기준금리 결정 자체의 발표 시각은 한국은행이 정해 두지 않아 남은 시간은 간담회 기준으로만 센다
BOK_LIVE_URL = "https://www.youtube.com/@theBankofKoreakr/streams"
BOK_PRESS_TIME = time(11, 10)

# 관심 기업의 실적 발표·컨퍼런스콜(웹캐스트) 공지가 올라오는 공식 IR 페이지 (2026-11-29 확인).
# 웹캐스트 링크는 회사가 일정을 알린 뒤에 이 페이지에 붙는다. WATCHLIST 에 기업을 넣으면 여기도 넣는다
IR_PAGES = {
    "005930.KS": "https://www.samsung.com/sec/ir/ir-events-presentations/events/",
    "000660.KS": "https://www.skhynix.com/ir/UI-FR-IR10/",
    "105560.KS": "https://www.kbfg.com/kor/ir/mgt-performance/list.jsp",
    "055550.KS": "https://www.shinhangroup.com/kr/ir/finance/investorPresentations",
    "086790.KS": "https://www.hanafn.com/ir/info/presentationsList.do",
    "316140.KS": "https://www.woorifg.com/kor/investor/ir/earnings-announcement/list.do",
    "NVDA": "https://investor.nvidia.com/events-and-presentations/events-and-presentations/default.aspx",
    "AAPL": "https://www.apple.com/investor/earnings-call/",
    "MSFT": "https://www.microsoft.com/en-us/investor/events/default",
    "GOOGL": "https://abc.xyz/investor/events/default.aspx",
    "AMZN": "https://ir.aboutamazon.com/events/default.aspx",
    "META": "https://investor.atmeta.com/investor-events/default.aspx",
    "TSLA": "https://ir.tesla.com/",
}

# Yahoo 컨퍼런스콜 시각이 예정일과 이만큼 넘게 떨어져 있으면 지난 분기 값으로 보고 버린다
CALL_MAX_GAP_DAYS = 3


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
            company = yf.Ticker(ticker)
            calendar = company.calendar
            days = [d for d in (calendar or {}).get("Earnings Date") or [] if isinstance(d, date)]
        except Exception as e:
            print(f"[events] {name} 실적 일정 실패: {e}")
            continue
        upcoming = sorted(d for d in days if d >= today)
        if not upcoming:
            continue
        day = upcoming[0]
        call_at = _call_at(company, day)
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
                # 회사가 알린 컨퍼런스콜 시작 시각 (Yahoo). 아직 안 알렸으면 None
                "call_at": call_at,
                "source": "Yahoo Finance",
                # 날짜가 범위로 오면 아직 확정 전이다
                "estimated": len(days) > 1,
            }
        )
    print(f"[events] 실적 일정 {len(events)}건")
    return events


def _call_at(company, day: date) -> datetime | None:
    """Yahoo 가 알려 준 실적 컨퍼런스콜 시작 시각(한국 시간).

    회사가 시각을 알리기 전에는 Yahoo 가 지난 분기 값을 그대로 두므로, 예정일과 가까울 때만 쓴다.
    예정일 자체의 시각(earningsTimestamp)은 '장 마감 뒤' 같은 자리 표시 값이라 쓰지 않는다.
    """
    try:
        stamp = (company.info or {}).get("earningsCallTimestampStart")
    except Exception as e:  # 시각은 덤이다. 못 받아도 날짜는 그대로 둔다
        print(f"[events] 컨퍼런스콜 시각 실패: {e}")
        return None
    if not isinstance(stamp, int | float) or stamp <= 0:
        return None
    at = datetime.fromtimestamp(stamp, UTC)
    if abs((at.date() - day).days) > CALL_MAX_GAP_DAYS:
        return None
    return at.astimezone(KST)


def with_watch(event: dict) -> dict:
    """일정에 보러 갈 공식 주소(watch_url)·이름(watch_label)·시작 시각(watch_at)을 붙인다. API 가 내보낼 때 쓴다."""
    kind = event.get("kind")
    if kind == "fomc":
        at = event.get("at")
        return {
            **event,
            "watch_url": FED_LIVE_URL,
            "watch_label": "기자회견 생중계",
            "watch_at": at + FED_PRESS_DELAY if at else None,
        }
    if kind == "bok":
        press = datetime.combine(date.fromisoformat(event["date"]), BOK_PRESS_TIME, KST)
        return {
            **event,
            "watch_url": BOK_LIVE_URL,
            "watch_label": "총재 기자간담회 생중계",
            "watch_at": press,
        }
    if kind == "earnings" and (url := IR_PAGES.get(event.get("ticker", ""))):
        return {
            **event,
            "watch_url": url,
            "watch_label": "IR 페이지",
            "watch_at": event.get("call_at"),
        }
    return event
