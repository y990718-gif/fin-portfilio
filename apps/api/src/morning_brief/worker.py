"""상주 프로세스. 시각은 모두 한국 시간.

- BRIEF_CRON  평일 아침 브리핑 생성
- REMIND_CRON 내일 일정(FOMC·금통위·실적 발표) 알림
- WATCH_CRON  긴급 이슈 감시
"""

from __future__ import annotations

from datetime import datetime

from apscheduler.schedulers.blocking import BlockingScheduler

from .config import KST, get_settings
from .db import get_db
from .issues import remind_tomorrow, run_watch
from .pipeline import run_once
from .schedule import parse_cron


def _safe(name: str, run) -> None:
    try:
        run(get_settings(), get_db())
    except Exception as e:  # 한 번 실패해도 다음 예약은 살아 있어야 한다
        print(f"[worker] {name} 실패: {e}")


def _job() -> None:
    _safe("브리핑 생성", run_once)


def _remind_job() -> None:
    _safe("일정 알림", remind_tomorrow)


def _watch_job() -> None:
    _safe("긴급 이슈 감시", run_watch)


def main() -> None:
    """예약(BRIEF·REMIND·WATCH_CRON)을 걸고 계속 돈다. REMIND·WATCH 는 비워 두면 걸지 않는다."""
    settings = get_settings()
    trigger = parse_cron(settings.brief_cron)
    scheduler = BlockingScheduler(timezone=KST)
    # 서버가 잠깐 꺼져 있다 켜져도 1시간 안이면 그날 것을 한 번만 만든다
    scheduler.add_job(
        _job, trigger, id="morning-brief", coalesce=True, max_instances=1, misfire_grace_time=3600
    )
    if settings.remind_cron:
        scheduler.add_job(
            _remind_job, parse_cron(settings.remind_cron), id="event-reminder", coalesce=True, max_instances=1,
            misfire_grace_time=3600,
        )  # fmt: skip
        print(f"[worker] 일정 알림: '{settings.remind_cron}' (KST)")
    if settings.watch_cron:
        # 감시는 자주 돌므로 놓친 회차를 몰아서 돌리지 않는다
        scheduler.add_job(
            _watch_job, parse_cron(settings.watch_cron), id="issue-watch", coalesce=True, max_instances=1,
            misfire_grace_time=600,
        )  # fmt: skip
        print(f"[worker] 긴급 이슈 감시: '{settings.watch_cron}' (KST)")
    get_db()  # 시작할 때 DB 연결과 인덱스를 확인해 설정 오류를 바로 드러낸다
    # start() 전의 작업에는 next_run_time 이 아직 없으므로 트리거에서 직접 계산한다
    next_run = trigger.get_next_fire_time(None, datetime.now(KST))
    print(f"[worker] 예약: '{settings.brief_cron}' (KST). 다음 실행: {next_run}")
    scheduler.start()
