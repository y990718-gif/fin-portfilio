// 시세 화면 부품: 오늘 시세 묶음 탭(QuoteTabs), 장중 실시간 안내(LiveNote), 전체 등락률 막대표(QuoteTable), 시장 탭 본문(MarketBoard).
// 숫자는 GPT 가 아니라 수집값 그대로 그린다. 등락 색은 한국식(상승 빨강·하락 파랑)이다.
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import type { Quote, QuoteGroup } from "../lib/api";
import { niceLimit } from "../lib/chart";
import { direction, formatChange, formatNumber, formatPct } from "../lib/format";
import { useNow } from "../lib/clock";
import { latestLiveTime, useLiveQuotes, withLive, type LiveState } from "../lib/live";
import { BOARDS, boardOf, boardQuotes, type BoardKey } from "../lib/market";
import { Icon } from "./Icon";
import { QuoteChart, Sparkline } from "./QuoteChart";

const GROUPS: QuoteGroup[] = ["환율", "증시", "금리·원자재", "심리"];
const BOARD_STORE = "quote-board";

interface Selection {
  selected: string | null;
  onSelect: (ticker: string) => void;
}

/** 마지막으로 본 시세 묶음. 사생활 보호 창처럼 저장소를 못 쓰면 국내로 연다 */
function savedBoard(): BoardKey {
  try {
    const saved = localStorage.getItem(BOARD_STORE);
    const board = BOARDS.find((b) => b.key === saved);
    if (board) return board.key;
  } catch {
    // 기본값으로 연다
  }
  return "kr";
}

function QuoteCard({ quote }: { quote: Quote }) {
  return (
    <>
      <span className="board-name">{quote.name}</span>
      {/* 장중 값이 바뀌면 key 가 바뀌어 새로 그려지며 잠깐 형광펜처럼 빛난다 (자리는 그대로) */}
      <span
        key={quote.live ? quote.price : "base"}
        className={quote.live ? "board-price tick" : "board-price"}
      >
        {formatNumber(quote.price, quote.digits)}
      </span>
      <span className={`board-change ${direction(quote.change)}`}>
        {formatChange(quote)} {formatPct(quote)}
      </span>
      <Sparkline quote={quote} />
    </>
  );
}

/**
 * 오늘 시세: 국내·해외·환율·금리·원자재 탭 + 지표 카드(값·등락폭·등락률·최근 추이).
 * onSelect 가 있으면 카드가 그래프 지표를 고르고(시장 탭), 없으면 누를 때 시장 탭 그래프로 간다(AI 브리핑).
 * 카드 줄 높이는 묶음을 바꿔도 같아서 아래 내용이 밀리지 않는다.
 */
export function QuoteTabs({
  quotes,
  selected = null,
  onSelect,
}: {
  quotes: Quote[];
  selected?: string | null;
  onSelect?: (ticker: string) => void;
}) {
  const [own, setOwn] = useState<BoardKey>(savedBoard);
  const listRef = useRef<HTMLUListElement>(null);
  const boards = BOARDS.filter((b) => boardQuotes(quotes, b.key).length > 0);
  const current = quotes.find((q) => q.ticker === selected);
  // 고른 지표가 탭에 없는 것(VIX 등)이면 지금 보던 탭을 그대로 둔다
  const wanted = (onSelect && current && boardOf(current)) || own;
  const active = boards.find((b) => b.key === wanted) ?? boards[0];
  const items = active ? boardQuotes(quotes, active.key) : [];

  // 고른 카드가 옆으로 가려져 있으면 그 카드까지만 가로로 민다 (세로 위치는 건드리지 않는다)
  useEffect(() => {
    const list = listRef.current;
    const card = list?.querySelector<HTMLElement>('[aria-pressed="true"]')?.parentElement;
    if (!list || !card) return;
    const hidden =
      card.offsetLeft < list.scrollLeft ||
      card.offsetLeft + card.offsetWidth > list.scrollLeft + list.clientWidth;
    if (hidden) list.scrollTo({ left: card.offsetLeft, behavior: "smooth" });
  }, [selected]);

  if (!active) return null;

  function pick(key: BoardKey) {
    if (onSelect) {
      const first = boardQuotes(quotes, key)[0];
      if (first) onSelect(first.ticker);
      return;
    }
    setOwn(key);
    try {
      localStorage.setItem(BOARD_STORE, key);
    } catch {
      // 저장하지 못해도 이번 화면은 바뀐다
    }
  }

  return (
    <div className="board">
      <div className="board-tabs" role="group" aria-label="시세 묶음">
        {boards.map((b) => (
          <button
            key={b.key}
            type="button"
            aria-pressed={b.key === active.key}
            onClick={() => pick(b.key)}
          >
            <Icon name={b.icon} />
            {b.label}
          </button>
        ))}
      </div>
      {/* 묶음이 바뀌면 목록을 새로 그려 가로 스크롤을 처음으로 돌린다 */}
      <ul
        key={active.key}
        ref={listRef}
        className="board-cards"
        aria-label={`${active.label} 시세`}
      >
        {items.map((q) => (
          <li key={q.ticker}>
            {onSelect ? (
              <button
                type="button"
                className="board-card"
                aria-pressed={q.ticker === selected}
                onClick={() => onSelect(q.ticker)}
              >
                <QuoteCard quote={q} />
              </button>
            ) : (
              <Link className="board-card" to={`/market?t=${encodeURIComponent(q.ticker)}`}>
                <QuoteCard quote={q} />
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

// 이보다 오래된 값은 "장중 실시간"이라 부르지 않는다
const FRESH_MS = 15 * 60_000;

/** 마지막 거래 시각을 "11월 28일 06:59" 처럼 (한국 시간) */
function lastTrade(iso: string): string {
  return new Date(iso).toLocaleString("ko-KR", {
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Seoul",
  });
}

/** 실시간 시각을 한국 시간 시:분:초로 */
function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "Asia/Seoul",
  });
}

/**
 * 카드 아래 한 줄: 장중 값이 들어오면 "장중 실시간 · 시각", 아니면 아침 수집값이라고 알린다.
 * 늘 한 줄을 차지해서 실시간이 붙었다 떨어져도 아래가 밀리지 않는다
 */
export function LiveNote({ quotes, live }: { quotes: Quote[]; live: LiveState }) {
  const now = useNow(15_000);
  const at = latestLiveTime(quotes);
  // Yahoo 는 연결하자마자 지난 거래값을 보내 준다. 장이 닫혀 있으면 그건 실시간이 아니다
  if (at && now - Date.parse(at) > FRESH_MS) {
    return (
      <p className="live-note">
        <span className="live-dot" aria-hidden="true" />장 마감 · 마지막 거래 {lastTrade(at)} 기준
        <span className="muted-text">· Yahoo</span>
      </p>
    );
  }
  if (at) {
    return (
      <p className="live-note is-live">
        <span className="live-dot" aria-hidden="true" />
        장중 실시간 · {clock(at)} 기준
        <span className="muted-text">· Yahoo, 지연될 수 있어요</span>
      </p>
    );
  }
  return (
    <p className="live-note">
      <span className="live-dot" aria-hidden="true" />
      {live.connected ? "아침 수집값 · 장이 열리면 실시간으로 바뀌어요" : "아침 수집값"}
    </p>
  );
}

/** AI 브리핑 탭의 오늘 시세: 아침 값 위에 장중 실시간 값을 덮어 보여 준다 */
export function LiveQuoteTabs({ quotes, since }: { quotes: Quote[]; since: string }) {
  const live = useLiveQuotes();
  const shown = withLive(quotes, live.quotes, since);
  return (
    <>
      <QuoteTabs quotes={shown} />
      <LiveNote quotes={shown} live={live} />
    </>
  );
}

/** 0 을 가운데 둔 등락률 막대. 오른쪽 빨강은 상승, 왼쪽 파랑은 하락 */
function PctBar({ pct, limit }: { pct: number; limit: number }) {
  const dir = direction(pct);
  const width = `${Math.min(Math.abs(pct) / limit, 1) * 50}%`;
  return (
    <span className="pct-bar">
      {dir !== "flat" && (
        <span
          className={`pct-fill ${dir}`}
          style={dir === "up" ? { left: "50%", width } : { right: "50%", width }}
        />
      )}
    </span>
  );
}

/** 전체 시세 막대표. 숫자는 GPT 가 아니라 이 코드가 수집값 그대로 그린다 */
export function QuoteTable({ quotes, selected, onSelect }: { quotes: Quote[] } & Selection) {
  // 막대 길이는 모든 지표가 같은 눈금을 쓴다. 환율처럼 거의 안 움직인 지표는 짧게 보이는 게 맞다
  const limit = niceLimit(Math.max(...quotes.map((q) => Math.abs(q.change_pct)), 0.5));
  return (
    <table className="quote-table">
      <thead>
        <tr>
          <th scope="col">종목</th>
          <th scope="col">종가 · 전일 대비</th>
          <th scope="col" className="bar-head" aria-label={`등락률 막대, 끝이 ±${limit}%`}>
            <span className="bar-scale">
              <span>−{limit}</span>
              <span>0</span>
              <span>+{limit}%</span>
            </span>
          </th>
          <th scope="col">등락률</th>
        </tr>
      </thead>
      {GROUPS.map((group) => {
        const rows = quotes.filter((q) => q.group === group);
        if (rows.length === 0) return null;
        return (
          <tbody key={group}>
            <tr className="quote-group">
              <th scope="colgroup" colSpan={4}>
                {group}
              </th>
            </tr>
            {rows.map((q) => {
              const dir = direction(q.change);
              const isSelected = q.ticker === selected;
              return (
                <tr
                  key={q.ticker}
                  className={isSelected ? "is-selected" : undefined}
                  onClick={() => onSelect(q.ticker)}
                >
                  <th scope="row">
                    <button type="button" className="row-pick" aria-pressed={isSelected}>
                      {q.name}
                    </button>
                  </th>
                  <td key={q.live ? q.price : "base"} className={q.live ? "tick" : undefined}>
                    {formatNumber(q.price, q.digits)}
                    <span className={`sub ${dir}`}>{formatChange(q)}</span>
                  </td>
                  <td className="bar-cell" aria-hidden="true">
                    <PctBar pct={q.change_pct} limit={limit} />
                  </td>
                  <td className={dir}>{formatPct(q)}</td>
                </tr>
              );
            })}
          </tbody>
        );
      })}
    </table>
  );
}

/** "오늘의 시세" 본문: 선택한 지표의 그래프 + 전체 막대표 */
export function MarketBoard({ quotes, selected, onSelect }: { quotes: Quote[] } & Selection) {
  if (quotes.length === 0) {
    return <p className="muted">시세를 가져오지 못했어요.</p>;
  }
  const quote = quotes.find((q) => q.ticker === selected) ?? quotes[0];
  return (
    <>
      <QuoteChart key={quote.ticker} quote={quote} />
      <QuoteTable quotes={quotes} selected={quote.ticker} onSelect={onSelect} />
      <p className="caption">
        종목을 누르면 위 그래프가 바뀌어요 · 마지막 거래일 기준 · Yahoo Finance (은행 고시 환율과
        조금 다를 수 있어요)
      </p>
    </>
  );
}
