import type { Quote, QuoteGroup } from "../lib/api";
import { niceLimit } from "../lib/chart";
import { direction, formatChange, formatNumber, formatPct } from "../lib/format";
import { STRIP_TICKERS } from "../lib/market";
import { QuoteChart, Sparkline } from "./QuoteChart";

const GROUPS: QuoteGroup[] = ["환율", "증시", "금리·원자재"];

interface Selection {
  selected: string | null;
  onSelect: (ticker: string) => void;
}

/** 주요 지표 띠. 신문 1면 위쪽의 시세 상자처럼 큰 숫자 + 최근 추이선. 누르면 그 지표 그래프로 간다 */
export function MarketStrip({ quotes, selected, onSelect }: { quotes: Quote[] } & Selection) {
  const picked = STRIP_TICKERS.flatMap((ticker) => quotes.filter((q) => q.ticker === ticker));
  const items = picked.length > 0 ? picked : quotes.slice(0, 5);
  if (items.length === 0) return null;
  return (
    <ul className="strip" aria-label="주요 지표">
      {items.map((q) => (
        <li key={q.ticker}>
          <button
            type="button"
            className="strip-item"
            aria-pressed={q.ticker === selected}
            onClick={() => onSelect(q.ticker)}
          >
            <span className="strip-name">{q.name}</span>
            <span className="strip-price">{formatNumber(q.price, q.digits)}</span>
            <span className={`strip-change ${direction(q.change)}`}>
              {formatChange(q)} {formatPct(q)}
            </span>
            <Sparkline quote={q} />
          </button>
        </li>
      ))}
    </ul>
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
                  <td>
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
