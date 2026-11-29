"""지난 브리핑에 나중에 생긴 항목을 채운다: 키워드·한 줄 결론·뉴스 분류(GPT), 공부 항목(GPT), 뉴스 대표 이미지.

이미 채워진 항목은 건너뛰므로 여러 번 돌려도 된다. GPT 요금이 드는 것은 키워드나 공부 항목(필기 개념)이 없는 브리핑뿐이다.
서버에서: sudo -u morning-brief bash -c 'set -a; . /etc/morning-brief/app.env; set +a; \\
  /opt/morning-brief/apps/api/.venv/bin/morning-brief backfill --dry-run'
"""

from __future__ import annotations

import requests
from openai import OpenAI
from pymongo import DESCENDING
from pymongo.database import Database

from . import images, store, summarize
from .config import Settings


def _image_candidate(link: str) -> str | None:
    """미리보기용: 대표 이미지 주소만 찾아본다. 실패한 기사는 후보 없음으로 센다"""
    try:
        return images.find_image_url(link, requests.Session())
    except Exception:
        return None


def run_backfill(settings: Settings, db: Database, *, limit: int, dry_run: bool) -> int:
    """최신 브리핑부터 limit 개까지 빠진 항목을 채운다. dry_run 은 저장만 안 한다(GPT 요금은 든다). 실패가 있으면 1."""
    client = (
        OpenAI(api_key=settings.openai_api_key, timeout=300, max_retries=2)
        if settings.openai_api_key
        else None
    )
    image_store = images.get_store(settings) if settings.images_enabled and not dry_run else None
    if not client:
        print("[backfill] OPENAI_API_KEY 없음 → 키워드·결론·분류는 건너뜀")
    if not settings.images_enabled:
        print("[backfill] S3_* 설정 없음 → 이미지는 건너뜀")

    failed = 0
    cursor = db.briefings.find({"content": {"$ne": None}}, {"date": 1, "content": 1}).sort("date", DESCENDING)
    for doc in cursor.limit(limit):
        date_iso, content = doc["date"], doc["content"]
        fields: dict = {}
        try:
            if client and not content.get("keywords"):
                extras = summarize.write_extras(
                    client, settings.openai_model, settings.openai_reasoning_effort, content
                )
                fields.update(extras)
                content = {**content, **extras}
            # 공부 탭(필기 개념·퀴즈·꼬리 질문). AI 요약이 없는 fallback 브리핑은 근거가 없어 건너뛴다
            if client and content.get("summary") and not content.get("concepts"):
                study = summarize.write_study(
                    client, settings.openai_model, settings.openai_reasoning_effort, content
                )
                fields.update(study)
                content = {**content, **study}
            news = content.get("top_news", [])
            if settings.images_enabled and any(not n.get("image") for n in news):
                if dry_run:
                    found = sum(1 for n in news if _image_candidate(n.get("link", "")))
                    print(f"[backfill] {date_iso} 이미지 후보 {found}/{len(news)}")
                else:
                    fields["top_news"] = images.attach_images(image_store, date_iso, news)
        except Exception as e:
            failed += 1
            print(f"[backfill] {date_iso} 실패: {e}")
            continue
        if not fields:
            continue
        if dry_run:
            print(
                f"[backfill] {date_iso} (저장 안 함) 키워드={fields.get('keywords')} 결론={fields.get('takeaways')}"
                f" 개념={[c['title'] for c in fields.get('concepts', [])]} 퀴즈={len(fields.get('quiz', []))}문제"
            )
        else:
            store.update_content(db, date_iso, fields)
            got = sum(1 for n in fields.get("top_news", content.get("top_news", [])) if n.get("image"))
            print(f"[backfill] {date_iso} 저장: {', '.join(fields)} (이미지 {got}개)")
    return 1 if failed else 0
