"""GPT 요약 입력·응답 처리와 지난 브리핑 채우기 시험."""

from __future__ import annotations

from types import SimpleNamespace

import pytest

from morning_brief.summarize import (
    BriefingDraft,
    BriefingExtras,
    Concept,
    Interview,
    NewsPick,
    NewsTag,
    QuizItem,
    StudyConcept,
    StudyExtras,
    Takeaways,
    Term,
    build_user_message,
    write_briefing,
    write_extras,
    write_study,
)

TAKEAWAYS = Takeaways(stocks="증시 결론", fx="환율 결론", rates_commodities="금리 결론")


def _draft(*article_ids: int) -> BriefingDraft:
    return BriefingDraft(
        summary=["요약 1", "요약 2", "요약 3"],
        stocks=["증시"],
        fx=["환율"],
        rates_commodities=["금리"],
        takeaways=TAKEAWAYS,
        top_news=[
            NewsPick(article_id=i, title=f"뉴스 {i}", summary="s", bank_view="b", category="금리")
            for i in article_ids
        ],
        bank_issues=["특별한 이슈 없음"],
        term=Term(term="기준금리", explanation="설명"),
        interview=Interview(question="질문", answer_points=["포인트"], follow_up="꼬리 질문"),
        keywords=["기준금리", "환율"],
        concepts=[
            Concept(topic="통화정책·금리", title="기준금리 전달 경로", explanation="설명", article_id=1),
            Concept(topic="환율·국제금융", title="원화 약세", explanation="설명", article_id=99),
        ],
        quiz=[
            QuizItem(question="O/X 문제", choices=["O", "X"], answer_no=2, explanation="해설"),
            QuizItem(
                question="정답 번호가 틀린 문제",
                choices=["가", "나", "다", "라"],
                answer_no=5,
                explanation="해설",
            ),
        ],
    )


class FakeResponses:
    def __init__(self, parsed):
        self.parsed = parsed
        self.calls = []

    def parse(self, **kwargs):
        self.calls.append(kwargs)
        return SimpleNamespace(output_parsed=self.parsed, status="completed", incomplete_details=None)


def test_기사번호를_실제_링크로_바꾸고_없는_번호는_버린다(quotes, articles):
    fake = FakeResponses(_draft(2, 99, 1))
    client = SimpleNamespace(responses=fake)

    content = write_briefing(client, "gpt-test", "medium", "2026년 10월 27일 (화)", quotes, articles)

    assert [n["link"] for n in content["top_news"]] == ["https://example.com/a2", "https://example.com/a1"]
    assert content["top_news"][0]["source"] == "CNBC Markets"
    assert "article_id" not in content["top_news"][0]
    call = fake.calls[0]
    assert call["model"] == "gpt-test"
    assert call["reasoning"] == {"effort": "medium"}
    assert call["text_format"] is BriefingDraft


def test_추론강도가_비어있으면_reasoning_을_보내지_않는다(quotes, articles):
    fake = FakeResponses(_draft(1))
    write_briefing(SimpleNamespace(responses=fake), "gpt-test", None, "오늘", quotes, articles)
    assert "reasoning" not in fake.calls[0]


def test_해석된_응답이_없으면_실패한다(quotes, articles):
    client = SimpleNamespace(responses=FakeResponses(None))
    with pytest.raises(RuntimeError, match="해석하지 못했습니다"):
        write_briefing(client, "gpt-test", "medium", "오늘", quotes, articles)


def test_뉴스에는_번호만_붙고_링크는_넘기지_않는다(quotes, articles):
    message = build_user_message("오늘", quotes, articles)
    assert "1. (연합뉴스 경제) 한은 기준금리 동결" in message
    assert "https://example.com" not in message
    assert "원/달러: 1,385.50" in message


def test_새_항목이_브리핑에_그대로_담긴다(quotes, articles):
    fake = FakeResponses(_draft(1))
    content = write_briefing(SimpleNamespace(responses=fake), "m", None, "오늘", quotes, articles)
    assert content["keywords"] == ["기준금리", "환율"]
    assert content["takeaways"]["fx"] == "환율 결론"
    assert content["top_news"][0]["category"] == "금리"


def test_지난_브리핑에_키워드_결론_분류를_채운다():
    stored = {
        "summary": ["요약"],
        "stocks": ["증시"],
        "fx": ["환율"],
        "rates_commodities": ["금리"],
        "top_news": [
            {"title": "뉴스 1", "summary": "s1", "link": "https://example.com/1"},
            {"title": "뉴스 2", "summary": "s2", "link": "https://example.com/2"},
        ],
    }
    extras = BriefingExtras(
        takeaways=TAKEAWAYS,
        keywords=["예대마진"],
        news_categories=[NewsTag(news_no=2, category="은행"), NewsTag(news_no=9, category="증시")],
    )
    fake = FakeResponses(extras)
    result = write_extras(SimpleNamespace(responses=fake), "m", None, stored)

    assert result["keywords"] == ["예대마진"]
    assert result["takeaways"]["stocks"] == "증시 결론"
    # 없는 번호(9)는 무시하고, 분류를 못 받은 뉴스는 비워 둔다. 링크 등 기존 필드는 그대로
    assert [n.get("category") for n in result["top_news"]] == [None, "은행"]
    assert result["top_news"][1]["link"] == "https://example.com/2"
    assert "[주요 뉴스]\n1. 뉴스 1 | s1" in fake.calls[0]["input"]


def test_필기_개념에_근거_기사를_붙이고_정답_번호가_틀린_퀴즈는_버린다(quotes, articles):
    fake = FakeResponses(_draft(1))
    content = write_briefing(SimpleNamespace(responses=fake), "m", None, "오늘", quotes, articles)

    first, missing = content["concepts"]
    assert first["link"] == "https://example.com/a1" and first["news_title"] == articles[0].title
    assert "article_id" not in first
    # 없는 기사 번호(99)는 링크 없이 개념만 남긴다
    assert missing["title"] == "원화 약세" and missing["link"] is None
    # 정답 번호(1부터)를 0부터로 바꾸고, 보기 밖 번호(5)인 문제는 뺀다
    assert content["quiz"] == [
        {"question": "O/X 문제", "choices": ["O", "X"], "answer": 1, "explanation": "해설"}
    ]
    assert content["interview"]["follow_up"] == "꼬리 질문"


def test_지난_브리핑에_공부_항목과_꼬리_질문을_채운다():
    stored = {
        "summary": ["요약"],
        "top_news": [{"title": "뉴스 1", "summary": "s1", "source": "연합", "link": "https://example.com/1"}],
        "interview": {"question": "기준금리 인상은 은행에 좋은가요?", "answer_points": ["포인트"]},
    }
    study = StudyExtras(
        concepts=[StudyConcept(topic="은행·금융산업", title="예대마진", explanation="설명", article_id=1)],
        quiz=[QuizItem(question="문제", choices=["가", "나", "다", "라"], answer_no=3, explanation="해설")],
        follow_up="꼬리 질문",
    )
    fake = FakeResponses(study)
    result = write_study(SimpleNamespace(responses=fake), "m", None, stored)

    assert result["concepts"][0]["link"] == "https://example.com/1"
    assert result["quiz"][0]["answer"] == 2
    # 원래 면접 질문·답변은 그대로 두고 꼬리 질문만 더한다
    assert result["interview"] == {**stored["interview"], "follow_up": "꼬리 질문"}
    assert "[면접 질문]\n기준금리 인상은 은행에 좋은가요?" in fake.calls[0]["input"]
