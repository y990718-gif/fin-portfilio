"""명령줄 진입점.

morning-brief run [--no-push] [--no-notion]   브리핑을 지금 한 번 만든다
morning-brief worker                          매일 아침 자동 생성 (서버에서 상주)
morning-brief vapid-keys                      알림용 VAPID 키를 새로 만든다 (처음 한 번)
morning-brief backfill [--limit N] [--dry-run]  지난 브리핑에 키워드·한 줄 결론·뉴스 분류·이미지를 채운다
morning-brief refresh                         히트맵(나스닥 100)·시장 심리·일정을 지금 새로 받는다 (GPT·알림 없음)
morning-brief watch [--no-push]               긴급 이슈 감시를 한 번 돌린다 (처음엔 기사만 본 것으로 적음)
morning-brief remind                          내일 일정 알림을 한 번 보낸다
morning-brief history [--days N] [--ticker T]  지표별 지난 종가를 채운다 (새 지표 추이 그래프용, 있는 날은 그대로)
"""

from __future__ import annotations

import argparse
import sys


def main() -> int:
    """하위 명령을 실행하고 종료 코드(0 성공, 1 실패·원자료 대체)를 돌려준다. 모듈은 명령마다 필요한 것만 불러온다."""
    parser = argparse.ArgumentParser(prog="morning-brief")
    sub = parser.add_subparsers(dest="command", required=True)
    run = sub.add_parser("run", help="브리핑을 지금 한 번 만든다")
    run.add_argument("--no-push", action="store_true", help="알림을 보내지 않음")
    run.add_argument("--no-notion", action="store_true", help="Notion 에 올리지 않음")
    sub.add_parser("worker", help="매일 아침 자동 생성")
    sub.add_parser("vapid-keys", help="알림용 VAPID 키 생성")
    backfill = sub.add_parser("backfill", help="지난 브리핑에 새 항목·이미지 채우기")
    backfill.add_argument("--limit", type=int, default=60, help="최근 몇 개 브리핑까지 (기본 60)")
    backfill.add_argument("--dry-run", action="store_true", help="결과만 보여 주고 저장하지 않음")
    sub.add_parser("refresh", help="히트맵·시장 심리·일정 새로 받기")
    watch = sub.add_parser("watch", help="긴급 이슈 감시 한 번")
    watch.add_argument("--no-push", action="store_true", help="알림을 보내지 않음")
    sub.add_parser("remind", help="내일 일정 알림 한 번")
    history = sub.add_parser("history", help="지표별 지난 종가 채우기")
    history.add_argument("--days", type=int, default=40, help="최근 몇 거래일까지 (기본 40)")
    history.add_argument("--ticker", action="append", help="이 지표만 (여러 번 쓸 수 있음, 없으면 전부)")
    args = parser.parse_args()

    if args.command in ("refresh", "watch", "remind"):
        from datetime import datetime

        from . import issues, store
        from .collect.heatmap import fetch_nasdaq100
        from .collect.sentiment import fetch_fear_greed
        from .config import KST, get_settings
        from .db import get_db

        settings, db, now = get_settings(), get_db(), datetime.now(KST)
        if args.command == "refresh":
            market_map = fetch_nasdaq100()
            if market_map:
                store.save_market_map(db, market_map, now)
            sentiment = fetch_fear_greed()
            if sentiment:
                store.save_sentiment(db, sentiment, now)
            issues.refresh_events(db, now)
            return 0 if market_map else 1
        if args.command == "watch":
            for alert in issues.run_watch(settings, db, now=now, send_push=not args.no_push):
                print(f"- [{alert['category']}] {alert['headline']} ({alert['source']})")
            return 0
        issues.remind_tomorrow(settings, db, now)
        return 0

    if args.command == "history":
        from datetime import datetime

        from . import store
        from .collect.market import fetch_history
        from .config import KST
        from .db import get_db

        quotes = fetch_history(args.days, args.ticker)
        added = store.insert_missing_quotes(get_db(), quotes, datetime.now(KST))
        print(f"[history] 받은 종가 {len(quotes)}건 중 새로 넣은 것 {added}건")
        return 0 if quotes else 1

    if args.command == "run":
        from .config import get_settings
        from .db import get_db
        from .markdown import briefing_markdown
        from .pipeline import run_once

        briefing = run_once(
            get_settings(), get_db(), send_push=not args.no_push, publish_notion=not args.no_notion
        )
        print(f"\n# {briefing['title']}\n\n{briefing_markdown(briefing)}")
        return 0 if briefing["status"] == "ok" else 1
    if args.command == "worker":
        from .worker import main as worker_main

        worker_main()
        return 0
    if args.command == "backfill":
        from .backfill import run_backfill
        from .config import get_settings
        from .db import get_db

        return run_backfill(get_settings(), get_db(), limit=args.limit, dry_run=args.dry_run)
    if args.command == "vapid-keys":
        from .push import generate_vapid_keys

        public, private = generate_vapid_keys()
        print("아래 두 줄을 .env 에 붙여 넣으세요. 비밀키는 절대 공유하거나 커밋하지 마세요.\n")
        print(f"VAPID_PUBLIC_KEY={public}")
        print(f"VAPID_PRIVATE_KEY={private}")
        return 0
    return 2


if __name__ == "__main__":
    sys.exit(main())
