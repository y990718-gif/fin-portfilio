"""저장된 브리핑을 마크다운으로 바꾼다. Notion 게시와 터미널 미리보기에 쓴다."""

from __future__ import annotations

GROUPS = ("증시", "환율", "금리·원자재", "심리")


def quote_line(q: dict) -> str:
    """시세 한 줄 → "코스피: 2,650.12 (▲20.12, +0.77%) [2026-10-26]". 숫자는 GPT 가 아니라 이 코드가 만든다."""
    digits = q["digits"]
    arrow = "▲" if q["change"] > 0 else "▼" if q["change"] < 0 else "–"
    return (
        f"{q['name']}: {q['price']:,.{digits}f} "
        f"({arrow}{abs(q['change']):,.{digits}f}, {q['change_pct']:+.2f}%) [{q['trade_date']}]"
    )


def _bullets(lines: list[str]) -> list[str]:
    return [f"- {line}" for line in lines]


def _section(title: str, content: dict, key: str) -> list[str]:
    """분야 제목 + (있으면) 한 줄 결론 + 줄글. 한 줄 결론은 나중에 생긴 항목이라 옛 브리핑에는 없다."""
    takeaway = (content.get("takeaways") or {}).get(key)
    return [title, *([f"**{takeaway}**"] if takeaway else []), *_bullets(content[key]), ""]


def briefing_markdown(briefing: dict) -> str:
    """브리핑 문서를 마크다운으로 바꾼다. AI 요약이 없으면(fallback) 헤드라인만 싣고, 시세는 항상 붙인다."""
    content = briefing.get("content")
    lines: list[str] = []
    if content:
        lines += ["## 🧭 오늘의 3줄 요약", *_bullets(content["summary"])]
        if content.get("keywords"):
            lines.append(f"- 키워드: {' · '.join(content['keywords'])}")
        lines.append("")
        lines += _section("## 📈 증시", content, "stocks")
        lines += _section("## 💱 환율", content, "fx")
        lines += _section("## 🏦 금리·원자재", content, "rates_commodities")
        lines.append("## 📰 주요 뉴스")
        for i, news in enumerate(content["top_news"], start=1):
            lines += [
                f"### {i}. {f'[{news["category"]}] ' if news.get('category') else ''}{news['title']}",
                f"- 요약: {news['summary']}",
                f"- 은행원 관점: {news['bank_view']}",
                f"- [원문 · {news['source']}]({news['link']})",
            ]
        lines += ["", "## 🏛️ 은행·금융권 이슈", *_bullets(content["bank_issues"]), ""]
        term = content["term"]
        lines += ["## 📚 오늘의 경제 용어", f"- **{term['term']}**: {term['explanation']}", ""]
        interview = content["interview"]
        lines += [
            "## 🎤 면접 대비 한 문장",
            f"- 질문: {interview['question']}",
            *[f"- 답변 포인트: {point}" for point in interview["answer_points"]],
            *([f"- 꼬리 질문: {interview['follow_up']}"] if interview.get("follow_up") else []),
            "",
        ]
        # 공부 탭 항목 (생기기 전 브리핑에는 없다)
        if content.get("concepts"):
            lines.append("## 📝 오늘의 필기 개념")
            lines += [f"- **[{c['topic']}] {c['title']}**: {c['explanation']}" for c in content["concepts"]]
            lines.append("")
        if content.get("quiz"):
            lines.append("## ✅ 확인 퀴즈")
            for i, q in enumerate(content["quiz"], start=1):
                lines += [
                    f"{i}. {q['question']} ({' / '.join(q['choices'])})",
                    f"   - 정답: {q['choices'][q['answer']]} · {q['explanation']}",
                ]
            lines.append("")
    else:
        lines += ["## ⚠️ AI 요약 없이 원자료만 정리했습니다", "", "## 📰 헤드라인"]
        lines += [f"- ({h['source']}) [{h['title']}]({h['link']})" for h in briefing.get("headlines", [])]
        lines.append("")

    lines.append("## 📊 오늘의 시세")
    for group in GROUPS:
        rows = [q for q in briefing.get("quotes", []) if q["group"] == group]
        if rows:
            lines.append(f"### {group}")
            lines += [f"- {quote_line(q)}" for q in rows]
    lines += ["", "## ✍️ 오늘 내 생각 한 줄", "- "]
    return "\n".join(lines)
