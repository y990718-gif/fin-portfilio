// AI 브리핑 한 장: AI 가 썼다는 안내 → 오늘 시세 → 한눈에 → 분야별 한 줄 → 뉴스, 넓은 화면은 오른쪽 공부 카드 단.
// GPT 요약이 없는 날(fallback)은 헤드라인만 보여 준다. 숫자·링크는 수집값 그대로다.
import { useState, type ReactNode } from "react";
import { Link } from "react-router";

import type { Briefing, BriefingContent, Quote } from "../lib/api";
import { direction, editionDate, formatNumber, formatPct, publishedTime } from "../lib/format";
import { Icon, type IconName } from "./Icon";
import { LiveQuoteTabs } from "./QuoteBoard";
import { Rich } from "./Rich";

/** 섹션 머리: 초록 아이콘 + 제목 */
export function Kicker({
  icon,
  children,
  note,
}: {
  icon: IconName;
  children: ReactNode;
  note?: ReactNode;
}) {
  return (
    <h2 className="kicker">
      <Icon name={icon} />
      {children}
      {note && <span className="kicker-note">{note}</span>}
    </h2>
  );
}

function Lines({ lines }: { lines: string[] }) {
  return (
    <ul className="lines">
      {lines.map((line) => (
        <li key={line}>
          <Rich text={line} />
        </li>
      ))}
    </ul>
  );
}

// 분야마다 결론 위에 붙일 시세 두 줄 (야후 티커). 숫자는 AI 가 아니라 수집값.
// 카드마다 두 줄로 맞춰야 카드 모양이 같아진다
const DESKS: {
  key: "fx" | "stocks" | "rates_commodities";
  title: string;
  icon: IconName;
  tickers: string[];
}[] = [
  { key: "fx", title: "환율", icon: "fx", tickers: ["KRW=X", "DX-Y.NYB"] },
  { key: "stocks", title: "증시", icon: "stocks", tickers: ["^KS11", "^IXIC"] },
  { key: "rates_commodities", title: "금리·원자재", icon: "rates", tickers: ["^TNX", "CL=F"] },
];

/** 분야 카드 안 시세 한 줄: 이름 · 값 · 등락률. 오늘 브리핑이면 누르면 시장 탭의 그 지표 그래프로 간다 */
function DeskQuote({ quote, linked }: { quote: Quote; linked: boolean }) {
  // 카드가 좁아 "미 국채 10년(%)" 같은 괄호 단위는 떼고, 전체 이름은 길게 누르거나 올리면 보이게 한다
  const short = quote.name.replace(/\s*\([^)]*\)$/, "");
  const body = (
    <>
      <span className="dq-name" title={quote.name}>
        {short}
      </span>
      <span className="dq-value">{formatNumber(quote.price, quote.digits)}</span>
      <span className={`dq-change ${direction(quote.change)}`}>{formatPct(quote)}</span>
    </>
  );
  return linked ? (
    <Link className="desk-quote" to={`/market?t=${encodeURIComponent(quote.ticker)}`}>
      {body}
    </Link>
  ) : (
    <span className="desk-quote">{body}</span>
  );
}

/** 분야 카드: 제목 → 시세 두 줄 → 한 줄 결론 → 근거 보기(맨 아래). 세 카드가 같은 순서·높이다 */
function DeskCard({
  desk,
  content,
  quotes,
  linked,
}: {
  desk: (typeof DESKS)[number];
  content: BriefingContent;
  quotes: Quote[];
  linked: boolean;
}) {
  const lines = content[desk.key];
  // 한 줄 결론이 없는 옛 브리핑은 첫 줄을 결론 자리에 둔다
  const takeaway = content.takeaways?.[desk.key] ?? lines[0];
  const rest = content.takeaways?.[desk.key] ? lines : lines.slice(1);
  const rows = desk.tickers.flatMap((t) => quotes.filter((q) => q.ticker === t));
  return (
    <article className="desk-card">
      <h3 className="desk-title">
        <Icon name={desk.icon} />
        {desk.title}
      </h3>
      {rows.length > 0 && (
        <ul className="desk-quotes">
          {rows.map((q) => (
            <li key={q.ticker}>
              <DeskQuote quote={q} linked={linked} />
            </li>
          ))}
        </ul>
      )}
      {takeaway && (
        <p className="takeaway">
          <Rich text={takeaway} />
        </p>
      )}
      {rest.length > 0 && (
        <details className="why">
          <summary>
            근거 {rest.length}줄 보기
            <Icon name="chevron" />
          </summary>
          <Lines lines={rest} />
        </details>
      )}
    </article>
  );
}

// 뉴스 분류별 사진 자리 그림. 분류가 없거나 모르는 값이면 신문 아이콘
const CATEGORY_ICON: Record<string, IconName> = {
  금리: "rates",
  환율: "fx",
  증시: "stocks",
  은행: "bank",
  부동산: "home",
  정책: "policy",
  기업: "company",
  해외: "globe",
};

/** 뉴스 사진 칸. 사진이 없거나 못 불러오면 같은 자리·크기에 분류 그림을 둬서 사진 유무로 모양이 달라지지 않게 한다 */
function NewsThumb({ image, category }: { image?: string | null; category?: string | null }) {
  const [failed, setFailed] = useState(false);
  if (image && !failed) {
    return (
      <img
        className="article-thumb"
        src={`/api/images/${image}`}
        alt=""
        width={640}
        height={336}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <span className="article-thumb thumb-placeholder" aria-hidden="true">
      <Icon name={(category && CATEGORY_ICON[category]) || "news"} />
      {category && <span>{category}</span>}
    </span>
  );
}

function FullBriefing({
  briefing,
  content,
  linked,
}: {
  briefing: Briefing;
  content: BriefingContent;
  linked: boolean;
}) {
  return (
    <div className="ai-body">
      <div className="ai-main">
        <section className="lead">
          <Kicker icon="summary">한눈에</Kicker>
          {content.keywords && content.keywords.length > 0 && (
            <ul className="keywords" aria-label="오늘의 키워드">
              {content.keywords.map((word) => (
                <li key={word}>{word}</li>
              ))}
            </ul>
          )}
          <ol className="lead-list">
            {content.summary.map((line, i) => (
              <li key={line}>
                <span className="lead-no">{i + 1}</span>
                <p>
                  <Rich text={line} />
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section className="desks">
          <Kicker icon="quotes" note="결론 먼저, 근거는 눌러서">
            분야별 한 줄
          </Kicker>
          <div className="desk-grid">
            {DESKS.map((desk) => (
              <DeskCard
                key={desk.key}
                desk={desk}
                content={content}
                quotes={briefing.quotes}
                linked={linked}
              />
            ))}
          </div>
        </section>

        <section className="news">
          <Kicker icon="news" note={`${content.top_news.length}건`}>
            주요 뉴스
          </Kicker>
          <ol className="articles">
            {content.top_news.map((news) => (
              <li key={news.link} className="article">
                <div className="article-main">
                  <h3>
                    {news.category && <span className="category">{news.category}</span>}
                    {news.title}
                  </h3>
                  <p className="article-text">
                    <Rich text={news.summary} />
                  </p>
                </div>
                <NewsThumb image={news.image} category={news.category} />
                <p className="margin-note">
                  <span className="note-label">은행원 관점</span>
                  <Rich text={news.bank_view} />
                </p>
                <a className="article-link" href={news.link} target="_blank" rel="noreferrer">
                  원문 · {news.source}
                  <Icon name="external" />
                </a>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <aside className="ai-rail">
        <section className="bank">
          <Kicker icon="bank">은행·금융권 이슈</Kicker>
          <Lines lines={content.bank_issues} />
        </section>

        <section className="term">
          <Kicker icon="term">오늘의 경제 용어</Kicker>
          <p className="term-word">
            <mark>{content.term.term}</mark>
          </p>
          <p className="term-text">
            <Rich text={content.term.explanation} />
          </p>
        </section>

        <section className="interview">
          <Kicker icon="interview">면접 대비 한 문장</Kicker>
          <div className="flashcard">
            <p className="flash-q">
              <span className="flash-mark">Q</span>
              {content.interview.question}
            </p>
            <ol className="flash-a">
              {content.interview.answer_points.map((point) => (
                <li key={point}>
                  <Rich text={point} />
                </li>
              ))}
            </ol>
          </div>
          {/* 오늘 브리핑에만: 지난 브리핑 화면에서는 공부 탭이 그날 것이 아니라 헷갈린다 */}
          {linked && content.concepts?.length ? (
            <Link to="/study" className="study-link">
              <Icon name="study" />
              필기 개념 {content.concepts.length}개 · 퀴즈 {content.quiz?.length ?? 0}문제 풀러 가기
            </Link>
          ) : null}
        </section>
      </aside>
    </div>
  );
}

/** GPT 요약이 실패한 날: 헤드라인만 보여 준다. 시세는 시장 탭에 그대로 있다 */
function FallbackBriefing({ briefing }: { briefing: Briefing }) {
  return (
    <div className="ai-body">
      <div className="ai-main">
        <section className="notice">
          <Icon name="alert" />
          <div>
            <h2>AI 요약 없이 원자료만 있어요</h2>
            <p>이날은 요약을 만들지 못했어요. 헤드라인과 시세만 확인해 주세요.</p>
          </div>
        </section>
        <section className="news">
          <Kicker icon="news">헤드라인</Kicker>
          <ul className="headlines">
            {briefing.headlines.map((h) => (
              <li key={h.link}>
                <a href={h.link} target="_blank" rel="noreferrer">
                  {h.title}
                </a>
                <span className="source"> {h.source}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

/** AI 브리핑 한 장. linked 면 시세 칸이 시장 탭으로 이어진다 (오늘 브리핑) */
export function BriefingView({
  briefing,
  linked = false,
}: {
  briefing: Briefing;
  linked?: boolean;
}) {
  const content = briefing.content;
  return (
    <article className="briefing">
      <header className="ai-head">
        <p className="ai-badge">
          <Icon name="ai" />
          AI 브리핑
        </p>
        <h1>{editionDate(briefing.date)}</h1>
        <p className="edition-meta">
          <span>{briefing.date.slice(0, 4)}년</span>
          <span>{publishedTime(briefing.created_at)} 발행</span>
          {briefing.model && <span>{briefing.model} 요약</span>}
        </p>
        <p className="ai-note">
          <Icon name="info" />
          <span>
            뉴스와 시세를 AI가 읽고 쓴 요약이에요. 숫자와 링크는 수집한 값 그대로이고, 원자료
            그래프는 {linked ? <Link to="/market">시장 탭</Link> : "아래 이날의 시세"}에 있어요.
          </span>
        </p>
      </header>
      {/* 오늘 브리핑에만: AI 글을 읽기 전에 수집한 시세를 묶음별로 훑는다. 지난 브리핑은 아래 '이날의 시세'에 있다 */}
      {linked && briefing.quotes.length > 0 && (
        <section className="today-board" aria-labelledby="today-board-title">
          <h2 className="kicker" id="today-board-title">
            <Icon name="quotes" />
            오늘 시세
            <span className="kicker-note">수집한 값 · 누르면 시장 탭 그래프</span>
          </h2>
          <LiveQuoteTabs quotes={briefing.quotes} since={briefing.created_at} />
        </section>
      )}
      {content ? (
        <FullBriefing briefing={briefing} content={content} linked={linked} />
      ) : (
        <FallbackBriefing briefing={briefing} />
      )}
    </article>
  );
}
