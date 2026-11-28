"""일정 하루 전 알림과 긴급 이슈 감시. 워커가 REMIND_CRON·WATCH_CRON 에 맞춰 부른다.

- 일정: FOMC·금통위·관심 기업 실적 발표일을 새로 받고, 내일 일정이 있으면 한 번만 알린다.
- 긴급 이슈: 처음 보는 기사만 GPT 에게 보여 주고, 엄격한 기준에 맞는 것만 골라 바로 알린다.
  처음 돌 때는 쌓여 있던 기사를 본 것으로만 적고 알리지 않는다.
"""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Literal

from openai import OpenAI
from pydantic import BaseModel, Field
from pymongo.database import Database

from . import push, store
from .collect.events import central_bank_events, earnings_events
from .collect.news import Article, fetch_news
from .config import KST, Settings

# 이보다 오래된 기사는 긴급 이슈로 보지 않는다 (감시 주기 1시간 + 피드 지연)
FRESH_HOURS = 3
# 한 번에 알리는 긴급 이슈 상한. 알림이 쏟아지지 않게
MAX_ALERTS = 3


def refresh_events(db: Database, now: datetime) -> None:
    """FOMC·금통위 공식 일정과 관심 기업 실적 예정일을 새로 받아 events 에 덮어쓴다."""
    store.upsert_events(db, central_bank_events() + earnings_events(now.date()), now)


def remind_tomorrow(settings: Settings, db: Database, now: datetime | None = None) -> list[dict]:
    """내일 일정 가운데 아직 안 알린 것을 한 번만 알리고 보낸 것으로 적는다. 갱신이 실패해도 저장된 일정으로 알린다."""
    now = now or datetime.now(KST)
    try:
        refresh_events(db, now)
    except Exception as e:  # 새로 못 받아도 이미 저장된 일정으로 알린다
        print(f"[issues] 일정 갱신 실패: {e}")
    tomorrow = (now.date() + timedelta(days=1)).isoformat()
    due = store.events_to_remind(db, tomorrow)
    if not due:
        print(f"[issues] {tomorrow} 일정 없음")
        return []
    if settings.push_enabled:
        result = push.broadcast(db, settings, push.reminder_payload(due))
        print(f"[issues] 내일 일정 {len(due)}건 알림: {result}")
    store.mark_reminded(db, [e["key"] for e in due], tomorrow)
    return due


# ── 긴급 이슈 ─────────────────────────────────────────

WATCH_PROMPT = """\
당신은 은행 취업을 준비하는 사람에게 장중 긴급 뉴스만 골라 알려 주는 편집자입니다.
아래 [새 기사] 가운데 지금 바로 휴대폰 알림을 보낼 만큼 큰 사건만 고르세요.

고를 것:
- 시가총액 상위 기업(엔비디아, 애플, 마이크로소프트, 알파벳, 아마존, 메타, 테슬라, 삼성전자, SK하이닉스 등)이나
  국내 금융지주·은행의 CEO 사임·선임·복귀
- 시장 예상을 크게 벗어난 실적이나 가이던스
- 대형 인수합병, 파산, 상장폐지
- 연준·한국은행의 예정에 없던 결정이나 의장 교체
- 서킷브레이커·사이드카 발동, 환율·금리의 급변
- 전쟁, 제재, 대규모 관세 같은 큰 정책 충격
- 은행 파산이나 대규모 금융사고

고르지 말 것: 평범한 시황 정리, 전망·칼럼·인터뷰, 이미 예정된 일정 소개, 작은 기업 소식,
[이미 알린 이슈]와 같은 사건을 다룬 기사.
확신이 없으면 고르지 마세요. 대부분은 빈 목록이 맞습니다.
기사에 없는 사실이나 숫자는 쓰지 말고, 쉬운 한국어로 짧게 쓰세요.
"""

Category = Literal["인사", "실적", "금리·정책", "시장 급변", "인수합병", "지정학", "금융사고"]


class UrgentPick(BaseModel):
    article_id: int = Field(description="[새 기사]의 번호")
    headline: str = Field(description="무슨 일인지 한 줄, 40자 안팎. 알림 본문이 된다")
    why: str = Field(description="시장이나 은행에 왜 중요한지 한 줄")
    category: Category


class UrgentPicks(BaseModel):
    picks: list[UrgentPick] = Field(description=f"긴급 이슈. 없으면 빈 목록. 최대 {MAX_ALERTS}개")


def _watch_message(fresh: list[Article], known: list[str]) -> str:
    news = "\n".join(f"{i}. ({a.source}) {a.title} | {a.summary}" for i, a in enumerate(fresh, start=1))
    return (
        "[이미 알린 이슈]\n" + ("\n".join(f"- {k}" for k in known) or "- (없음)") + f"\n\n[새 기사]\n{news}"
    )


def pick_urgent(
    client: OpenAI, model: str, reasoning_effort: str | None, fresh: list[Article], known: list[str]
) -> list[UrgentPick]:
    """WATCH_PROMPT 기준으로 GPT 가 새 기사 가운데 긴급 이슈를 고른다. 최대 MAX_ALERTS 개, 해석 못 하면 RuntimeError."""
    options = {"reasoning": {"effort": reasoning_effort}} if reasoning_effort else {}
    response = client.responses.parse(
        model=model,
        instructions=WATCH_PROMPT,
        input=_watch_message(fresh, known),
        text_format=UrgentPicks,
        max_output_tokens=4_000,
        **options,
    )
    parsed = response.output_parsed
    if parsed is None:
        raise RuntimeError(f"GPT 응답을 해석하지 못했습니다 (status={response.status})")
    return parsed.picks[:MAX_ALERTS]


def run_watch(
    settings: Settings,
    db: Database,
    *,
    now: datetime | None = None,
    client: OpenAI | None = None,
    send_push: bool = True,
) -> list[dict]:
    """긴급 이슈 감시 한 번. 처음엔 기사를 본 것으로만 적고, 이후엔 FRESH_HOURS 안의 새 기사에서 최대 MAX_ALERTS 개를 알린다."""
    now = now or datetime.now(KST)
    first_run = not store.watch_started(db)
    articles = [a for a in fetch_news() if a.link]
    fresh_links = set(store.unseen_links(db, [a.link for a in articles], now))
    if first_run:
        print(f"[watch] 처음 실행: 기사 {len(fresh_links)}건을 본 것으로만 적고 알리지 않음")
        return []

    cutoff = now - timedelta(hours=FRESH_HOURS)
    fresh = [
        a for a in articles if a.link in fresh_links and (a.published_at is None or a.published_at >= cutoff)
    ]
    print(f"[watch] 새 기사 {len(fresh)}건")
    if not fresh or not settings.openai_api_key:
        return []

    client = client or OpenAI(api_key=settings.openai_api_key, timeout=300, max_retries=2)
    # 같은 사건을 또 알리지 않게 최근 48시간 동안 알린 이슈 제목(최대 20개)을 GPT 에게 함께 보여 준다
    known = [a["headline"] for a in store.recent_alerts(db, 20, since=now - timedelta(hours=48))]
    # 감시는 하루에 여러 번 돌므로 생각을 짧게 시킨다
    picks = pick_urgent(client, settings.openai_model, "low", fresh, known)

    alerts = []
    for pick in picks:
        if not 1 <= pick.article_id <= len(fresh):
            continue
        article = fresh[pick.article_id - 1]
        alert = {
            "headline": pick.headline,
            "why": pick.why,
            "category": pick.category,
            "title": article.title,
            "source": article.source,
            "link": article.link,
            "published_at": article.published_at,
            "created_at": now,
        }
        if store.save_alert(db, alert):
            alerts.append(alert)
    print(f"[watch] 긴급 이슈 {len(alerts)}건")
    if alerts and send_push and settings.push_enabled:
        for alert in alerts:
            print(f"[watch] 알림: {push.broadcast(db, settings, push.alert_payload(alert))}")
    return alerts
