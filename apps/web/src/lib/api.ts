// 백엔드(apps/api) 응답 형태와 호출 함수. 필드를 바꾸면 apps/api/src/morning_brief/pipeline.py 와 맞춘다.
import { useCallback, useEffect, useRef, useState } from "react";

export type QuoteGroup = "증시" | "환율" | "금리·원자재" | "심리";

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
  /** 장중 실시간 값을 덮어쓴 경우에만 (lib/live.ts). 받은 시각과 장 구분 */
  live?: { time: string; session: LiveSession };
}

/** Yahoo 장 구분: 장 전 · 정규장 · 장 마감 후 · 시간 외 */
export type LiveSession = "pre" | "regular" | "post" | "extended" | null;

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
  /** follow_up(꼬리 질문)은 공부 탭이 생긴 뒤 브리핑부터 (지난 브리핑은 backfill 로 채움) */
  interview: { question: string; answer_points: string[]; follow_up?: string };
  takeaways?: Takeaways;
  keywords?: string[];
  /** 공부 탭: 필기 개념·확인 퀴즈. 생기기 전 브리핑과 AI 요약이 없는 날에는 없다 */
  concepts?: Concept[];
  quiz?: QuizItem[];
}

/** 은행 필기(경제·금융 상식) 테마. apps/api summarize.StudyTopic 과 같은 목록·순서 */
export const STUDY_TOPICS = [
  "통화정책·금리",
  "환율·국제금융",
  "은행·금융산업",
  "가계부채",
  "물가·고용",
  "증시·자본시장",
  "재정·경기",
  "디지털금융",
] as const;

export type StudyTopic = (typeof STUDY_TOPICS)[number];

/** 오늘 뉴스로 배우는 필기 개념. 근거 기사는 코드가 붙인 실제 링크 (번호가 틀리면 null) */
export interface Concept {
  topic: StudyTopic;
  title: string;
  explanation: string;
  news_title: string | null;
  source: string | null;
  link: string | null;
}

/** 확인 퀴즈 한 문제. answer 는 choices 의 0부터 번호 */
export interface QuizItem {
  question: string;
  choices: string[];
  answer: number;
  explanation: string;
}

/** 공부 탭 테마 노트·오답 노트용: 지난 브리핑 하루치의 공부 항목 */
export interface StudyDay {
  date: string;
  concepts: Concept[];
  quiz: QuizItem[];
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

/** 실패 종류: 서버가 오류로 답함(http) · 시간 안에 답이 없음(timeout) · 인터넷이 끊김(offline) */
export type FailKind = "http" | "timeout" | "offline";

export class ApiError extends Error {
  readonly status: number;
  readonly kind: FailKind;

  constructor(status: number, message: string, kind: FailKind = "http") {
    super(message);
    this.status = status;
    this.kind = kind;
  }
}

// 이 시간 안에 답이 없으면 응답 지연 화면을 보여 준다. 홈서버가 잠깐 바빠도 기다릴 만큼은 넉넉하게
export const REQUEST_TIMEOUT_MS = 15_000;

/** /api 호출 공용 함수. 실패하면 서버가 준 detail 문구를 담은 ApiError 를 던진다 */
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      signal: controller.signal,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch (error) {
    // 시간 초과는 AbortError, 연결 자체가 안 되면 TypeError 로 온다
    if (controller.signal.aborted) throw new ApiError(0, "응답이 늦어요", "timeout");
    if (!navigator.onLine || error instanceof TypeError) {
      throw new ApiError(0, "인터넷 연결이 끊겼어요", "offline");
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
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
  ticker?: string;
  /** 정확한 발표 시각 (UTC ISO). 공식 시각이 있는 FOMC 만 */
  at?: string | null;
  /** 회사가 알린 실적 컨퍼런스콜 시작 시각 (Yahoo). 알리기 전·옛 일정에는 없다 */
  call_at?: string | null;
  /** 보러 갈 공식 페이지(생중계·IR)와 이름, 중계 시작 시각. API 가 붙인다 */
  watch_url?: string;
  watch_label?: string;
  watch_at?: string | null;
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

/** CNN 공포·탐욕 지수 (0~100, 미국 증시 기준) */
export interface Sentiment {
  index: "fear_greed";
  date: string;
  score: number;
  rating: string | null;
  previous_close: number | null;
  week_ago: number | null;
  month_ago: number | null;
  year_ago: number | null;
  components: { key: string; name: string; about: string; score: number; rating: string | null }[];
  history: { date: string; score: number }[];
  source: string;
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
  study: (limit = 60) => request<StudyDay[]>(`/api/study?limit=${limit}`),
  sentiment: () => request<Sentiment>("/api/sentiment/latest"),
  events: (days = 60) => request<MarketEvent[]>(`/api/events/upcoming?days=${days}`),
  alerts: (limit = 20) => request<Alert[]>(`/api/alerts?limit=${limit}`),
  quoteHistory,
};

type Result<T> =
  | { status: "loading" }
  | { status: "error"; error: ApiError | Error }
  | { status: "ready"; data: T };

/** 화면이 받는 상태. reload 로 실패한 것을 다시 부른다 (다시 시도 버튼) */
export type ApiState<T> = Result<T> & { reload: () => void };

/** 화면에서 API 를 부를 때 쓰는 훅. key 가 바뀌거나 reload 를 부를 때만 다시 불러온다. */
export function useApi<T>(load: () => Promise<T>, key: string): ApiState<T> {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<Result<T> & { key: string; attempt: number }>({
    status: "loading",
    key,
    attempt: 0,
  });
  // load 는 렌더마다 새로 만들어지므로 최신 것을 ref 에 담아 두고 key·attempt 로만 다시 부른다
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    let cancelled = false;
    loadRef.current().then(
      (data) => !cancelled && setState({ status: "ready", data, key, attempt }),
      (error: Error) => !cancelled && setState({ status: "error", error, key, attempt }),
    );
    return () => {
      cancelled = true;
    };
  }, [key, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  // 인터넷이 끊겨 실패했다면 다시 연결될 때 저절로 다시 부른다
  const failed = state.status === "error" && state.key === key;
  useEffect(() => {
    if (!failed) return;
    window.addEventListener("online", reload);
    return () => window.removeEventListener("online", reload);
  }, [failed, reload]);

  const current: Result<T> =
    state.key === key && state.attempt === attempt ? state : { status: "loading" };
  return { ...current, reload };
}
