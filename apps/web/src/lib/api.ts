// 백엔드(apps/api) 응답 형태와 호출 함수. 필드를 바꾸면 apps/api/src/morning_brief/pipeline.py 와 맞춘다.
import { useEffect, useRef, useState } from "react";

export type QuoteGroup = "증시" | "환율" | "금리·원자재";

export interface Quote {
  group: QuoteGroup;
  name: string;
  ticker: string;
  price: number;
  prev: number;
  change: number;
  change_pct: number;
  trade_date: string;
  digits: number;
}

export interface NewsItem {
  title: string;
  summary: string;
  bank_view: string;
  source: string;
  link: string;
  /** 금리·환율·증시 같은 분류. 나중에 생긴 항목이라 옛 브리핑에는 없을 수 있다 */
  category?: string;
  /** 대표 이미지 키 (/api/images/<키>). 이미지를 못 받은 뉴스에는 없다 */
  image?: string;
}

/** 분야별 한 줄 결론. 나중에 생긴 항목이라 옛 브리핑에는 없을 수 있다 */
export interface Takeaways {
  stocks: string;
  fx: string;
  rates_commodities: string;
}

export interface BriefingContent {
  summary: string[];
  stocks: string[];
  fx: string[];
  rates_commodities: string[];
  top_news: NewsItem[];
  bank_issues: string[];
  term: { term: string; explanation: string };
  interview: { question: string; answer_points: string[] };
  takeaways?: Takeaways;
  keywords?: string[];
}

export interface Briefing {
  date: string;
  date_label: string;
  title: string;
  status: "ok" | "fallback";
  content: BriefingContent | null;
  quotes: Quote[];
  headlines: { source: string; title: string; link: string }[];
  model: string | null;
  created_at: string;
}

export interface BriefingSummary {
  date: string;
  title: string;
  status: "ok" | "fallback";
  headline: string | null;
  /** 그날의 코스피·원/달러 등락률. 이 필드가 생기기 전 서버라면 없을 수 있다 */
  market?: { ticker: string; name: string; change_pct: number }[];
}

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** /api 호출 공용 함수. 실패하면 서버가 준 detail 문구를 담은 ApiError 를 던진다 */
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(response.status, body?.detail ?? `요청 실패 (${response.status})`);
  }
  return response.json() as Promise<T>;
}

// 지표별 시세 기록(최근 60거래일). 지표 띠와 그래프가 같은 지표를 함께 쓰므로 한 번만 받는다
const historyCache = new Map<string, Promise<Quote[]>>();

function quoteHistory(ticker: string): Promise<Quote[]> {
  let pending = historyCache.get(ticker);
  if (!pending) {
    pending = request<Quote[]>(`/api/quotes/${encodeURIComponent(ticker)}/history?days=60`);
    pending.catch(() => historyCache.delete(ticker));
    historyCache.set(ticker, pending);
  }
  return pending;
}

/** 나스닥 100 히트맵 한 종목. 숫자는 Nasdaq 이 준 값 그대로 */
export interface MarketMapItem {
  symbol: string;
  name: string;
  sector: string;
  market_cap: number;
  price: number | null;
  change: number | null;
  change_pct: number;
}

export interface MarketMap {
  index: string;
  /** 현지 거래일 */
  trade_date: string;
  items: MarketMapItem[];
}

/** 일정: FOMC·금통위·실적 발표. date 는 한국 날짜 */
export interface MarketEvent {
  key: string;
  kind: "fomc" | "bok" | "earnings";
  title: string;
  date: string;
  time_label?: string;
  note?: string;
  source?: string;
  estimated?: boolean;
  company?: string;
}

/** GPT 가 고른 긴급 이슈 */
export interface Alert {
  headline: string;
  why: string;
  category: string;
  title: string;
  source: string;
  link: string;
  created_at: string;
}

export interface BriefingRange {
  count: number;
  first: string | null;
  last: string | null;
}

// 오늘 브리핑은 AI 브리핑·시장 탭이 함께 쓰므로 잠깐 담아 둔다 (아침에 새로 나오므로 5분만)
let latestCache: { at: number; pending: Promise<Briefing> } | null = null;

function latestBriefing(): Promise<Briefing> {
  if (!latestCache || Date.now() - latestCache.at > 5 * 60_000) {
    const pending = request<Briefing>("/api/briefings/latest");
    pending.catch(() => (latestCache = null));
    latestCache = { at: Date.now(), pending };
  }
  return latestCache.pending;
}

export const api = {
  latestBriefing,
  briefing: (date: string) => request<Briefing>(`/api/briefings/${date}`),
  /** 최신순. before 를 주면 그날보다 앞선 것 (무한 스크롤 다음 쪽) */
  briefings: (limit = 60, before?: string) =>
    request<BriefingSummary[]>(`/api/briefings?limit=${limit}${before ? `&before=${before}` : ""}`),
  briefingRange: () => request<BriefingRange>("/api/briefings/range"),
  nearestBriefings: (date: string) =>
    request<{ exact: boolean; before: string | null; after: string | null }>(
      `/api/briefings/nearest?date=${date}`,
    ),
  heatmap: () => request<MarketMap>("/api/heatmap/latest"),
  events: (days = 60) => request<MarketEvent[]>(`/api/events/upcoming?days=${days}`),
  alerts: (limit = 20) => request<Alert[]>(`/api/alerts?limit=${limit}`),
  quoteHistory,
};

type State<T> =
  | { status: "loading" }
  | { status: "error"; error: ApiError | Error }
  | { status: "ready"; data: T };

/** 화면에서 API 를 부를 때 쓰는 훅. key 가 바뀔 때만 다시 불러온다. */
export function useApi<T>(load: () => Promise<T>, key: string): State<T> {
  const [state, setState] = useState<State<T> & { key: string }>({ status: "loading", key });
  // load 는 렌더마다 새로 만들어지므로 최신 것을 ref 에 담아 두고 key 로만 다시 부른다
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    let cancelled = false;
    loadRef.current().then(
      (data) => !cancelled && setState({ status: "ready", data, key }),
      (error: Error) => !cancelled && setState({ status: "error", error, key }),
    );
    return () => {
      cancelled = true;
    };
  }, [key]);

  return state.key === key ? state : { status: "loading" };
}
