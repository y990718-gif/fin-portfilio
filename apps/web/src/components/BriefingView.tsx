// AI 브리핑 한 장: AI 가 썼다는 안내 → 오늘 시세 → 한눈에 → 분야별 한 줄 → 뉴스, 넓은 화면은 오른쪽 공부 카드 단.
// GPT 요약이 없는 날(fallback)은 헤드라인만 보여 준다. 숫자·링크는 수집값 그대로다.
import type { ReactNode } from "react";
import { Link } from "react-router";

import type { Briefing, BriefingContent, Quote } from "../lib/api";
import { direction, editionDate, formatNumber, formatPct, publishedTime } from "../lib/format";
import { Icon, type IconName } from "./Icon";
import { QuoteTabs } from "./QuoteBoard";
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

// 분야마다 결론 옆에 붙일 시세 (야후 티커). 숫자는 AI 가 아니라 수집값
const DESKS: {
  key: "fx" | "stocks" | "rates_commodities";
  title: string;
  icon: IconName;
  tickers: string[];
}[] = [
  { key: "fx", title: "환율", icon: "fx", tickers: ["KRW=X"] },
  { key: "stocks", title: "증시", icon: "stocks", tickers: ["^KS11", "^IXIC"] },
  { key: "rates_commodities", title: "금리·원자재", icon: "rates", tickers: ["^TNX", "CL=F"] },
];

/** 결론 옆 시세 한 칸. 오늘 브리핑이면 누르면 시장 탭의 그 지표 그래프로 간다 */
function QuoteChip({ quote, linked }: { quote: Quote; linked: boolean }) {
  const body = (
    <>
      <span className="chip-name">{quote.name}</span>
      <span className="chip-value">{formatNumber(quote.price, quote.digits)}</span>
      <span className={`chip-change ${direction(quote.change)}`}>{formatPct(quote)}</span>
    </>
  );
  return linked ? (
    <Link className="quote-chip" to={`/market?t=${encodeURIComponent(quote.ticker)}`}>
      {body}
    </Link>
  ) : (
    <span className="quote-chip">{body}</span>
  );
}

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
  const chips = desk.tickers.flatMap((t) => quotes.filter((q) => q.ticker === t));
  return (
    <article className="desk-card">
      <header className="desk-head">
        <h3>
          <Icon name={desk.icon} />
          {desk.title}
        </h3>
        <div className="desk-chips">
          {chips.map((q) => (
            <QuoteChip key={q.ticker} quote={q} linked={linked} />
          ))}
        </div>
      </header>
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
                {news.image && (
                  <img
                    className="article-thumb"
                    src={`/api/images/${news.image}`}
                    alt=""
                    width={640}
                    height={336}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => (e.currentTarget.hidden = true)}
                  />
                )}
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
          <QuoteTabs quotes={briefing.quotes} />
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
