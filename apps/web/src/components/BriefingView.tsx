import { useState, type ReactNode } from "react";

import type { Briefing, BriefingContent } from "../lib/api";
import { editionDate, publishedTime } from "../lib/format";
import { defaultTicker } from "../lib/market";
import { Icon, type IconName } from "./Icon";
import { MarketBoard, MarketStrip } from "./QuoteBoard";
import { Rich } from "./Rich";

/** 섹션 머리. 굵은 괘선 아래 아이콘과 제목을 둔다. */
function Kicker({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <h2 className="kicker">
      <Icon name={icon} />
      {children}
    </h2>
  );
}

/** 분야 해설: (있으면) 굵은 한 줄 결론 + 근거 줄글 */
function Desk({
  icon,
  title,
  takeaway,
  lines,
}: {
  icon: IconName;
  title: string;
  takeaway?: string;
  lines: string[];
}) {
  return (
    <section>
      <Kicker icon={icon}>{title}</Kicker>
      {takeaway && <p className="takeaway">{takeaway}</p>}
      <Lines lines={lines} />
    </section>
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

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

interface Market {
  ticker: string | null;
  onSelect: (ticker: string) => void;
}

/** 오늘의 시세: 지표 그래프 + 막대표. 맨 위 지표 띠에서 고른 지표와 같은 선택을 쓴다 */
function MarketSection({ briefing, market }: { briefing: Briefing; market: Market }) {
  return (
    <section className="market" id="market">
      <Kicker icon="quotes">오늘의 시세</Kicker>
      <MarketBoard quotes={briefing.quotes} selected={market.ticker} onSelect={market.onSelect} />
    </section>
  );
}

// 화면이 넓으면 왼쪽(기사)·오른쪽(시세표·용어·면접) 2단, 좁으면 한 줄로 세운다.
// 좁은 화면의 순서는 styles.css 의 order 가 정한다.
function FullEdition({
  briefing,
  content,
  market,
}: {
  briefing: Briefing;
  content: BriefingContent;
  market: Market;
}) {
  return (
    <div className="front">
      <div className="front-main">
        <section className="lead">
          <Kicker icon="summary">오늘의 3줄 요약</Kicker>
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

        <div className="desk">
          <Desk icon="fx" title="환율" takeaway={content.takeaways?.fx} lines={content.fx} />
          <Desk
            icon="stocks"
            title="증시"
            takeaway={content.takeaways?.stocks}
            lines={content.stocks}
          />
          <Desk
            icon="rates"
            title="금리·원자재"
            takeaway={content.takeaways?.rates_commodities}
            lines={content.rates_commodities}
          />
        </div>

        <section className="news">
          <Kicker icon="news">주요 뉴스</Kicker>
          <ol className="articles">
            {content.top_news.map((news, i) => (
              <li key={news.link} className="article">
                <span className="article-no">{pad(i + 1)}</span>
                <h3>
                  {news.category && <span className="category">{news.category}</span>}
                  {news.title}
                </h3>
                <div className="article-side">
                  {news.image && (
                    <img
                      className="article-image"
                      src={`/api/images/${news.image}`}
                      alt=""
                      width={640}
                      height={336}
                      loading="lazy"
                      decoding="async"
                      onError={(e) => (e.currentTarget.hidden = true)}
                    />
                  )}
                  <aside className="margin-note">
                    <p className="note-label">은행원 관점</p>
                    <p>
                      <Rich text={news.bank_view} />
                    </p>
                  </aside>
                </div>
                <p className="article-text">
                  <Rich text={news.summary} />
                </p>
                <a className="article-link" href={news.link} target="_blank" rel="noreferrer">
                  원문 보기 · {news.source}
                  <Icon name="external" />
                </a>
              </li>
            ))}
          </ol>
        </section>

        <section className="bank">
          <Kicker icon="bank">은행·금융권 이슈</Kicker>
          <Lines lines={content.bank_issues} />
        </section>
      </div>

      <div className="front-rail">
        <MarketSection briefing={briefing} market={market} />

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
      </div>
    </div>
  );
}

/** GPT 요약이 실패한 날: 시세와 헤드라인만 보여 준다. */
function FallbackEdition({ briefing, market }: { briefing: Briefing; market: Market }) {
  return (
    <div className="front">
      <div className="front-main">
        <section className="notice">
          <Icon name="alert" />
          <div>
            <h2>AI 요약 없이 원자료만 보여 드려요</h2>
            <p>오늘은 요약을 만들지 못했어요. 헤드라인과 시세만 확인해 주세요.</p>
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
      <div className="front-rail">
        <MarketSection briefing={briefing} market={market} />
      </div>
    </div>
  );
}

export function BriefingView({ briefing }: { briefing: Briefing }) {
  const content = briefing.content;
  const [picked, setPicked] = useState<string | null>(null);
  const market: Market = {
    ticker: picked ?? defaultTicker(briefing.quotes),
    onSelect: setPicked,
  };

  // 맨 위 띠에서 고르면 그래프가 화면 밖일 때 그래프 자리로 내려 준다
  function selectFromStrip(ticker: string) {
    setPicked(ticker);
    const section = document.getElementById("market");
    const top = section?.getBoundingClientRect().top ?? 0;
    if (section && (top < 0 || top > window.innerHeight * 0.6)) {
      section.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <article className="briefing">
      <header className="edition">
        <h1>{editionDate(briefing.date)}</h1>
        <p className="edition-meta">
          <span>{briefing.date.slice(0, 4)}년</span>
          <span>{publishedTime(briefing.created_at)} 발행</span>
          <span>{content ? "AI 요약판" : "원자료판"}</span>
        </p>
      </header>
      <MarketStrip quotes={briefing.quotes} selected={market.ticker} onSelect={selectFromStrip} />
      {content ? (
        <FullEdition briefing={briefing} content={content} market={market} />
      ) : (
        <FallbackEdition briefing={briefing} market={market} />
      )}
      <footer className="colophon">
        숫자와 링크는 수집한 원자료 그대로 싣습니다
        {briefing.model && ` · 요약 ${briefing.model}`}
      </footer>
    </article>
  );
}
