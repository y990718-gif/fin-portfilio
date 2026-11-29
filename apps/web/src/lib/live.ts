// 장중 실시간 시세: /api/live(SSE)를 한 번만 열어 여러 화면 부품이 나눠 쓴다.
// 화면이 숨겨지면(다른 앱·잠금) 닫고, 다시 보이면 연다. 끊기면 브라우저가 retry 간격(5초)으로 다시 붙는다.
import { useEffect, useSyncExternalStore } from "react";

import type { LiveSession, Quote } from "./api";

export interface LiveQuote {
  ticker: string;
  price: number;
  change: number;
  change_pct: number;
  time: string | null;
  session: LiveSession;
}

export interface LiveState {
  /** 지표별 가장 최근 값 */
  quotes: Record<string, LiveQuote>;
  /** 서버가 Yahoo 스트림에 붙어 있는지 */
  connected: boolean;
  /** 앱과 서버 사이 연결이 열려 있는지 */
  open: boolean;
}

let state: LiveState = { quotes: {}, connected: false, open: false };
const listeners = new Set<() => void>();
let source: EventSource | null = null;
let users = 0;

function update(next: Partial<LiveState>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function start() {
  if (source || document.hidden) return;
  source = new EventSource("/api/live");
  source.onopen = () => update({ open: true });
  source.onerror = () => update({ open: false, connected: false });
  source.addEventListener("status", (e) => {
    update({ connected: Boolean(JSON.parse((e as MessageEvent).data).live) });
  });
  source.addEventListener("quotes", (e) => {
    const batch = JSON.parse((e as MessageEvent).data) as Record<string, LiveQuote>;
    update({ quotes: { ...state.quotes, ...batch } });
  });
}

function stop() {
  source?.close();
  source = null;
  update({ open: false, connected: false });
}

// 화면이 숨겨지면 연결을 닫아 휴대폰 배터리·데이터와 서버 자리를 아낀다
function onVisibility() {
  if (document.hidden) stop();
  else if (users > 0) start();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 실시간 시세를 쓰는 화면에서 부른다. 마지막 화면이 사라지면 연결을 닫는다 */
export function useLiveQuotes(): LiveState {
  useEffect(() => {
    users += 1;
    if (users === 1) document.addEventListener("visibilitychange", onVisibility);
    start();
    return () => {
      users -= 1;
      if (users === 0) {
        document.removeEventListener("visibilitychange", onVisibility);
        stop();
      }
    };
  }, []);
  return useSyncExternalStore(subscribe, () => state);
}

/**
 * 아침 시세 위에 장중 값을 덮는다. since(브리핑을 만든 시각)보다 뒤에 받은 값만 쓴다.
 * 장이 닫혀 있으면 새 값이 없으니 아침 수집값이 그대로 남는다
 */
export function withLive(quotes: Quote[], live: Record<string, LiveQuote>, since: string): Quote[] {
  const from = Date.parse(since);
  return quotes.map((quote) => {
    const tick = live[quote.ticker];
    if (!tick?.time || !(Date.parse(tick.time) > from)) return quote;
    return {
      ...quote,
      price: tick.price,
      change: tick.change,
      change_pct: tick.change_pct,
      prev: tick.price - tick.change,
      live: { time: tick.time, session: tick.session },
    };
  });
}

/** 가장 최근에 받은 장중 값의 시각. 없으면 null */
export function latestLiveTime(quotes: Quote[]): string | null {
  const times = quotes.flatMap((q) => (q.live ? [q.live.time] : []));
  return times.length ? times.reduce((a, b) => (a > b ? a : b)) : null;
}
