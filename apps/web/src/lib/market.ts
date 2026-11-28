import type { Quote } from "./api";

// 브리핑 맨 위 띠에 크게 보여 줄 지표 (야후 티커). 목록에 없는 티커는 건너뛴다
export const STRIP_TICKERS = ["^KS11", "KRW=X", "^IXIC", "^GSPC", "^TNX"];

/** 처음 그래프로 보여 줄 지표: 띠의 첫 지표(코스피), 없으면 목록 첫 지표 */
export function defaultTicker(quotes: Quote[]): string | null {
  return STRIP_TICKERS.find((t) => quotes.some((q) => q.ticker === t)) ?? quotes[0]?.ticker ?? null;
}
