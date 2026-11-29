// 시세 지표 묶기: 오늘 시세 탭(국내·해외·환율·금리·원자재)에 넣을 지표와 처음 그래프로 보여 줄 지표.
import type { IconName } from "../components/Icon";
import type { Quote } from "./api";

export type BoardKey = "kr" | "global" | "fx" | "rates";

// 오늘 시세 탭 묶음 (야후 티커, 보여 줄 순서). 목록에 없는 새 지표는 수집 그룹을 따라 들어간다
export const BOARDS: { key: BoardKey; label: string; icon: IconName; tickers: string[] }[] = [
  // 국내는 지수 둘 + 관심이 가장 많이 몰리는 대표 종목 둘(삼성전자·SK하이닉스)
  { key: "kr", label: "국내", icon: "won", tickers: ["^KS11", "^KQ11", "005930.KS", "000660.KS"] },
  {
    key: "global",
    label: "해외",
    icon: "globe",
    tickers: ["^DJI", "^IXIC", "^GSPC", "^N225", "000001.SS"],
  },
  {
    key: "fx",
    label: "환율",
    icon: "fx",
    tickers: ["KRW=X", "JPYKRW=X", "EURKRW=X", "KRWCNY=X", "DX-Y.NYB"],
  },
  { key: "rates", label: "금리·원자재", icon: "rates", tickers: ["^TNX", "CL=F", "GC=F"] },
];

const LISTED = new Set(BOARDS.flatMap((b) => b.tickers));

/** BOARDS 에 없는 지표가 들어갈 묶음. 시장 심리(VIX)는 따로 패널이 있어 어느 탭에도 넣지 않는다 */
function fallbackBoard(quote: Quote): BoardKey | null {
  if (quote.group === "심리") return null;
  if (quote.group === "환율") return "fx";
  if (quote.group === "금리·원자재") return "rates";
  return /\.(KS|KQ)$/.test(quote.ticker) ? "kr" : "global";
}

/** 한 묶음에 들어갈 시세. 정해 둔 순서대로, 그다음 목록에 없는 같은 그룹 지표 */
export function boardQuotes(quotes: Quote[], key: BoardKey): Quote[] {
  const board = BOARDS.find((b) => b.key === key)!;
  const listed = board.tickers.flatMap((t) => quotes.filter((q) => q.ticker === t));
  const extra = quotes.filter((q) => !LISTED.has(q.ticker) && fallbackBoard(q) === key);
  return [...listed, ...extra];
}

/** 지표가 들어갈 시세 묶음. BOARDS 에 없는 지표는 수집 그룹·티커로 정한다 */
export function boardOf(quote: Quote): BoardKey | null {
  return BOARDS.find((b) => b.tickers.includes(quote.ticker))?.key ?? fallbackBoard(quote);
}

/** 처음 그래프로 보여 줄 지표: 코스피, 없으면 목록 첫 지표 */
export function defaultTicker(quotes: Quote[]): string | null {
  return quotes.find((q) => q.ticker === "^KS11")?.ticker ?? quotes[0]?.ticker ?? null;
}
