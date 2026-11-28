import type { Quote, QuoteGroup } from "../lib/api";
import { direction, formatChange, formatNumber, formatPct } from "../lib/format";

const GROUPS: QuoteGroup[] = ["환율", "증시", "금리·원자재"];

// 브리핑 맨 위 띠에 크게 보여 줄 지표 (야후 티커). 목록에 없는 티커는 건너뛴다
const STRIP_TICKERS = ["^KS11", "KRW=X", "^IXIC", "^GSPC", "^TNX"];

/** 주요 지표 띠. 신문 1면 위쪽의 시세 상자처럼 큰 숫자로 보여 준다. */
export function MarketStrip({ quotes }: { quotes: Quote[] }) {
  const picked = STRIP_TICKERS.flatMap((ticker) => quotes.filter((q) => q.ticker === ticker));
  const items = picked.length > 0 ? picked : quotes.slice(0, 5);
  if (items.length === 0) return null;
  return (
    <ul className="strip" aria-label="주요 지표">
      {items.map((q) => {
        const dir = direction(q.change);
        return (
          <li key={q.ticker} className="strip-item">
            <span className="strip-name">{q.name}</span>
            <span className="strip-price">{formatNumber(q.price, q.digits)}</span>
            <span className={`strip-change ${dir}`}>
              {formatChange(q)} {formatPct(q)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** 전체 시세표. 숫자는 GPT 가 아니라 이 코드가 수집값 그대로 그린다. */
export function QuoteTable({ quotes }: { quotes: Quote[] }) {
  if (quotes.length === 0) {
    return <p className="muted">시세를 가져오지 못했어요.</p>;
  }
  return (
    <>
      <table className="quote-table">
        <thead>
          <tr>
            <th scope="col">종목</th>
            <th scope="col">종가</th>
            <th scope="col">전일 대비</th>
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
                return (
                  <tr key={q.ticker}>
                    <th scope="row">{q.name}</th>
                    <td>{formatNumber(q.price, q.digits)}</td>
                    <td className={dir}>{formatChange(q)}</td>
                    <td className={dir}>{formatPct(q)}</td>
                  </tr>
                );
              })}
            </tbody>
          );
        })}
      </table>
      <p className="caption">
        마지막 거래일 기준 · Yahoo Finance (은행 고시 환율과 조금 다를 수 있어요)
      </p>
    </>
  );
}
