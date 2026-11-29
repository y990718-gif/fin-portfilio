"""수집한 시세·뉴스를 GPT(OpenAI)로 '출근 전 5분 브리핑'으로 정리.

GPT 에게는 정해진 구조(BriefingDraft)로만 답하게 한다. 숫자는 [시세 데이터]에 있는 값만 쓰게 하고,
뉴스 링크는 GPT 가 쓰지 않고 기사 번호(article_id)만 고르게 한 뒤 코드가 진짜 링크를 붙인다.
공부 탭(은행 필기·면접 준비)의 필기 개념·확인 퀴즈·꼬리 질문도 같은 응답에서 함께 만든다.
"""

from __future__ import annotations

from typing import Literal

from openai import OpenAI
from pydantic import BaseModel, Field

from .collect.market import Quote
from .collect.news import Article

SYSTEM_PROMPT = """\
당신은 은행 취업을 준비하는 사회초년생을 위해 매일 아침 경제 브리핑을 쓰는 애널리스트입니다.
독자는 출근길 5분 안에 읽고, 면접이나 업무 대화에서 오늘 시장 이야기를 할 수 있어야 합니다.

규칙:
- 숫자(지수, 환율, 금리, 등락률)는 제공된 [시세 데이터]에 있는 값만 쓰세요. 없는 숫자는 만들지 마세요.
- 뉴스 내용은 제공된 [뉴스 목록]에 근거해서만 쓰고, 추측은 '전망'이라고 분명히 표시하세요.
- 뉴스를 고를 때는 [뉴스 목록]의 번호를 article_id 로 적으세요. 링크 주소는 적지 마세요.
- 쉬운 한국어로, 문장은 짧게. 전문 용어는 처음 나올 때 괄호로 짧게 풀어 주세요.
- 각 항목은 한 문장씩, 마크다운 기호 없이 평문으로 쓰세요.
- 필기 개념(concepts)과 확인 퀴즈(quiz)는 은행 필기시험(경제·금융 상식)에 나오는 일반 원리로 쓰세요.
  경제학 교과서에서 확인되는 내용만 쓰고, 오늘 뉴스는 그 원리의 예로만 연결하세요.
- 퀴즈는 오늘 개념으로 풀 수 있게 내고 정답이 하나뿐이게 하세요. 문제와 보기에도 [시세 데이터]에 없는 숫자는 넣지 마세요.
"""


# 뉴스 분류. 앱이 뉴스 옆에 꼬리표로 보여 준다
NewsCategory = Literal["금리", "환율", "증시", "은행", "부동산", "정책", "기업", "해외"]


class NewsPick(BaseModel):
    article_id: int = Field(description="[뉴스 목록]에서 고른 기사 번호")
    title: str = Field(description="뉴스 제목을 짧게 다듬은 것")
    summary: str = Field(description="2줄 이내 요약")
    bank_view: str = Field(
        description="은행원 관점: 예대마진, 대출 수요, 건전성, 외환, 규제 등 은행 업무와의 연결 1줄"
    )
    category: NewsCategory = Field(description="이 뉴스를 가장 잘 나타내는 분류 하나")


class Takeaways(BaseModel):
    """분야별 한 줄 결론. 앱이 각 분야 맨 위에 굵게 보여 주고, 아래 줄글은 근거가 된다."""

    stocks: str = Field(description="증시 한 줄 결론. 25자 안팎, 숫자 없이 방향과 이유만")
    fx: str = Field(description="환율 한 줄 결론. 25자 안팎, 숫자 없이 방향과 이유만")
    rates_commodities: str = Field(description="금리·원자재 한 줄 결론. 25자 안팎, 숫자 없이 방향과 이유만")


KEYWORDS_DESCRIPTION = "오늘 브리핑을 대표하는 키워드 3~5개. 각각 2~8자 명사, 숫자 없이"


class Term(BaseModel):
    term: str = Field(description="오늘 뉴스와 관련된 경제 용어 하나")
    explanation: str = Field(description="뜻을 2줄로, 오늘 뉴스와 연결해서")


class Interview(BaseModel):
    question: str = Field(description="오늘 이슈로 은행 면접에서 나올 법한 질문 1개")
    answer_points: list[str] = Field(description="답변의 핵심 논리 2~3개")
    follow_up: str = Field(description="면접관이 이 답변에 이어서 물을 꼬리 질문 1개")


# 은행 필기(경제·금융 상식) 테마. 공부 탭이 지난 브리핑의 개념을 이 테마별로 모은다(테마 노트)
StudyTopic = Literal[
    "통화정책·금리",
    "환율·국제금융",
    "은행·금융산업",
    "가계부채",
    "물가·고용",
    "증시·자본시장",
    "재정·경기",
    "디지털금융",
]


class Concept(BaseModel):
    topic: StudyTopic = Field(description="이 개념에 가장 가까운 필기 테마 하나")
    title: str = Field(description="개념 이름. 15자 안팎 (예: 기준금리가 경제에 퍼지는 길)")
    explanation: str = Field(
        description="원리를 2~3문장으로. 앞은 교과서의 일반 원리, 마지막 문장은 오늘 뉴스와의 연결"
    )
    article_id: int = Field(description="이 개념과 이어지는 [뉴스 목록]의 기사 번호")


class QuizItem(BaseModel):
    question: str = Field(description="문제 한 문장. O/X 문제는 참·거짓을 가릴 수 있는 문장으로")
    choices: list[str] = Field(description="보기. O/X 문제면 ['O', 'X'], 객관식이면 4개")
    answer_no: int = Field(description="정답 보기의 번호 (1부터)")
    explanation: str = Field(description="왜 정답인지 2문장 안으로, 오늘 개념과 이어서")


class BriefingDraft(BaseModel):
    """GPT 가 채우는 브리핑 구조. 앱 화면의 카드 순서와 같다."""

    summary: list[str] = Field(description="오늘 시장을 이해하는 데 가장 중요한 세 가지, 각 한 줄")
    stocks: list[str] = Field(description="국내·미국·아시아 증시 흐름과 이유, 3~4줄")
    fx: list[str] = Field(
        description="원/달러 중심 환율 움직임의 원인과 은행·수출입 기업·개인에게 주는 영향, 2~3줄"
    )
    rates_commodities: list[str] = Field(description="미 국채 금리, 유가, 금 흐름과 의미, 2~3줄")
    takeaways: Takeaways
    top_news: list[NewsPick] = Field(description="오늘의 주요 뉴스 5개")
    bank_issues: list[str] = Field(
        description="금융당국, 한국은행, 시중은행 관련 소식 2~3개. 없으면 '특별한 이슈 없음' 한 줄"
    )
    term: Term
    interview: Interview
    keywords: list[str] = Field(description=KEYWORDS_DESCRIPTION)
    concepts: list[Concept] = Field(description="오늘 뉴스로 배우는 은행 필기 개념 2~3개. 서로 다른 테마로")
    quiz: list[QuizItem] = Field(description="필기 개념을 확인하는 퀴즈 3문제. O/X 와 4지선다를 섞어서")


def build_user_message(date_label: str, quotes: list[Quote], articles: list[Article]) -> str:
    """GPT 에게 줄 입력: 시세 줄과 번호 붙인 뉴스 목록. 링크는 넘기지 않고 번호만 고르게 한다."""
    quote_lines = "\n".join(f"- [{q.group}] {q.line()}" for q in quotes) or "- (시세 수집 실패)"
    news_lines = (
        "\n".join(f"{i}. ({a.source}) {a.title} | {a.summary}" for i, a in enumerate(articles, start=1))
        or "- (뉴스 수집 실패)"
    )
    return (
        f"오늘은 {date_label}입니다. 아래 데이터로 오늘 아침 브리핑을 작성하세요.\n\n"
        f"[시세 데이터] (괄호 안 날짜는 마지막 거래일)\n{quote_lines}\n\n"
        f"[뉴스 목록] (최근 24시간, 앞의 숫자가 기사 번호)\n{news_lines}"
    )


def attach_links(draft: BriefingDraft, articles: list[Article]) -> dict:
    """GPT 가 고른 기사 번호를 실제 출처·링크로 바꾼다. 없는 번호를 고른 뉴스는 버린다."""
    content = draft.model_dump()
    news = []
    for pick in draft.top_news:
        if not 1 <= pick.article_id <= len(articles):
            print(f"[summarize] 없는 기사 번호 {pick.article_id} 무시")
            continue
        article = articles[pick.article_id - 1]
        news.append(
            {
                "title": pick.title,
                "summary": pick.summary,
                "bank_view": pick.bank_view,
                "category": pick.category,
                "source": article.source,
                "link": article.link,
            }
        )
    content["top_news"] = news
    content["concepts"] = [
        _concept(c.model_dump(), articles[c.article_id - 1] if 1 <= c.article_id <= len(articles) else None)
        for c in draft.concepts
    ]
    content["quiz"] = clean_quiz([q.model_dump() for q in draft.quiz])
    return content


def _concept(concept: dict, article: Article | dict | None) -> dict:
    """개념에 근거 기사의 제목·출처·링크를 붙인다. 번호가 틀리면 링크 없이 개념만 둔다."""
    concept.pop("article_id", None)
    if isinstance(article, Article):
        return {**concept, "news_title": article.title, "source": article.source, "link": article.link}
    if article:  # 저장된 브리핑의 주요 뉴스 (지난 브리핑 채우기)
        return {
            **concept,
            "news_title": article["title"],
            "source": article.get("source"),
            "link": article.get("link"),
        }
    return {**concept, "news_title": None, "source": None, "link": None}


def clean_quiz(items: list[dict]) -> list[dict]:
    """정답 번호(1부터)를 화면이 쓰는 0부터 번호(answer)로 바꾸고, 보기 수나 정답 번호가 틀린 문제는 버린다."""
    quiz = []
    for item in items:
        choices, answer_no = item.get("choices") or [], item.get("answer_no", 0)
        if not 2 <= len(choices) <= 5 or not 1 <= answer_no <= len(choices):
            print(f"[summarize] 퀴즈 정답 번호가 맞지 않아 뺌: {item.get('question')}")
            continue
        quiz.append(
            {
                "question": item["question"],
                "choices": choices,
                "answer": answer_no - 1,
                "explanation": item["explanation"],
            }
        )
    return quiz


def write_briefing(
    client: OpenAI,
    model: str,
    reasoning_effort: str | None,
    date_label: str,
    quotes: list[Quote],
    articles: list[Article],
) -> dict:
    """GPT 로 브리핑을 쓰고 고른 기사 번호에 실제 링크를 붙인다. 응답을 해석 못 하면 RuntimeError."""
    options = {"reasoning": {"effort": reasoning_effort}} if reasoning_effort else {}
    response = client.responses.parse(
        model=model,
        instructions=SYSTEM_PROMPT,
        input=build_user_message(date_label, quotes, articles),
        text_format=BriefingDraft,
        max_output_tokens=16_000,
        **options,
    )
    draft = response.output_parsed
    if draft is None:
        # 거절(refusal)이거나 토큰이 모자라 중간에 끊긴 경우
        raise RuntimeError(
            f"GPT 응답을 해석하지 못했습니다 (status={response.status}, "
            f"incomplete={response.incomplete_details})"
        )
    return attach_links(draft, articles)


# ── 이미 쌓인 브리핑에 새 항목 채우기 ─────────────────────────────
# 키워드·한 줄 결론·뉴스 분류가 생기기 전에 만든 브리핑에, 저장된 내용만 읽혀 이 세 가지를 채운다.

EXTRAS_PROMPT = """\
아래는 이미 완성된 아침 경제 브리핑입니다. 이 내용에만 근거해서 요청한 항목을 채우세요.
새로운 사실이나 숫자를 더하지 마세요. 쉬운 한국어로, 마크다운 기호 없이 쓰세요.
"""


class NewsTag(BaseModel):
    news_no: int = Field(description="[주요 뉴스]의 번호")
    category: NewsCategory


class BriefingExtras(BaseModel):
    takeaways: Takeaways
    keywords: list[str] = Field(description=KEYWORDS_DESCRIPTION)
    news_categories: list[NewsTag] = Field(description="[주요 뉴스] 각각의 분류")


def _extras_message(content: dict) -> str:
    news = "\n".join(
        f"{i}. {n['title']} | {n['summary']}" for i, n in enumerate(content.get("top_news", []), start=1)
    )
    return (
        "[3줄 요약]\n"
        + "\n".join(content.get("summary", []))
        + "\n\n[증시]\n"
        + "\n".join(content.get("stocks", []))
        + "\n\n[환율]\n"
        + "\n".join(content.get("fx", []))
        + "\n\n[금리·원자재]\n"
        + "\n".join(content.get("rates_commodities", []))
        + "\n\n[주요 뉴스]\n"
        + (news or "- (없음)")
    )


def write_extras(client: OpenAI, model: str, reasoning_effort: str | None, content: dict) -> dict:
    """저장된 브리핑 내용으로 키워드·한 줄 결론·뉴스 분류를 만든다. 반환값은 content 에 덮어쓸 필드들."""
    options = {"reasoning": {"effort": reasoning_effort}} if reasoning_effort else {}
    response = client.responses.parse(
        model=model,
        instructions=EXTRAS_PROMPT,
        input=_extras_message(content),
        text_format=BriefingExtras,
        max_output_tokens=4_000,
        **options,
    )
    extras = response.output_parsed
    if extras is None:
        raise RuntimeError(f"GPT 응답을 해석하지 못했습니다 (status={response.status})")
    categories = {tag.news_no: tag.category for tag in extras.news_categories}
    top_news = [
        {**news, "category": categories.get(i, news.get("category"))}
        for i, news in enumerate(content.get("top_news", []), start=1)
    ]
    return {
        "takeaways": extras.takeaways.model_dump(),
        "keywords": extras.keywords,
        "top_news": top_news,
    }


# 공부 항목이 생기기 전에 만든 브리핑에, 저장된 내용만 읽혀 필기 개념·퀴즈·꼬리 질문을 채운다.


class StudyConcept(Concept):
    article_id: int = Field(description="이 개념과 이어지는 [주요 뉴스]의 번호")


class StudyExtras(BaseModel):
    concepts: list[StudyConcept] = Field(
        description="이 브리핑으로 배우는 은행 필기 개념 2~3개. 서로 다른 테마로"
    )
    quiz: list[QuizItem] = Field(description="필기 개념을 확인하는 퀴즈 3문제. O/X 와 4지선다를 섞어서")
    follow_up: str = Field(description="[면접 질문]에 면접관이 이어서 물을 꼬리 질문 1개")


STUDY_PROMPT = (
    EXTRAS_PROMPT
    + """필기 개념과 퀴즈는 은행 필기시험(경제·금융 상식)에 나오는 일반 원리로 쓰세요.
경제학 교과서에서 확인되는 내용만 쓰고, 브리핑 내용은 그 원리의 예로만 연결하세요.
퀴즈는 정답이 하나뿐이게 하고, 문제와 보기에 브리핑에 없는 숫자를 넣지 마세요.
"""
)


def write_study(client: OpenAI, model: str, reasoning_effort: str | None, content: dict) -> dict:
    """저장된 브리핑으로 공부 항목을 만든다. 반환값은 content 에 덮어쓸 필드들 (concepts·quiz·interview)."""
    options = {"reasoning": {"effort": reasoning_effort}} if reasoning_effort else {}
    interview = content.get("interview") or {}
    response = client.responses.parse(
        model=model,
        instructions=STUDY_PROMPT,
        input=_extras_message(content) + f"\n\n[면접 질문]\n{interview.get('question', '- (없음)')}",
        text_format=StudyExtras,
        max_output_tokens=6_000,
        **options,
    )
    study = response.output_parsed
    if study is None:
        raise RuntimeError(f"GPT 응답을 해석하지 못했습니다 (status={response.status})")
    news = content.get("top_news", [])
    fields = {
        "concepts": [
            _concept(c.model_dump(), news[c.article_id - 1] if 1 <= c.article_id <= len(news) else None)
            for c in study.concepts
        ],
        "quiz": clean_quiz([q.model_dump() for q in study.quiz]),
    }
    if interview:
        fields["interview"] = {**interview, "follow_up": study.follow_up}
    return fields
