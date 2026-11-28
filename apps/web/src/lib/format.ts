// 숫자·날짜를 화면 글자로 바꾸는 함수 모음. 등락 방향(up·down·flat)은 색 클래스 이름으로도 쓴다.
import type { Quote } from "./api";

/** 한국 증시 관례대로 상승은 빨강(up), 하락은 파랑(down). */
export function direction(change: number): "up" | "down" | "flat" {
  if (change > 0) return "up";
  if (change < 0) return "down";
  return "flat";
}

/** 천 단위 쉼표 + 지표별 소수 자릿수 고정 → "1,385.50" */
export function formatNumber(value: number, digits: number): string {
  return value.toLocaleString("ko-KR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/** 전일 대비 → "▲0.82" */
export function formatChange(quote: Quote): string {
  const arrow = { up: "▲", down: "▼", flat: "–" }[direction(quote.change)];
  return `${arrow}${formatNumber(Math.abs(quote.change), quote.digits)}`;
}

/** 등락률 → "+0.06%" */
export function formatPct(quote: Quote): string {
  return `${quote.change_pct >= 0 ? "+" : ""}${quote.change_pct.toFixed(2)}%`;
}

/** 등락률만 있을 때 → "▼6.16%" */
export function formatPctArrow(pct: number): string {
  const arrow = { up: "▲", down: "▼", flat: "–" }[direction(pct)];
  return `${arrow}${Math.abs(pct).toFixed(2)}%`;
}

/** "2026-10-27" → "10.27". 그래프 가로축 글자 */
export function axisDate(date: string): string {
  const [, month, day] = date.split("-");
  return `${Number(month)}.${day}`;
}

/** "2026-10-27" → { year: 2026, month: 10, day: 27, weekday: "화" } */
export function dateParts(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  const weekday = "일월화수목금토"[new Date(year, month - 1, day).getDay()];
  return { year, month, day, weekday };
}

/** "2026-10-27" → "10월 27일 (화)" */
export function shortDate(date: string): string {
  const { month, day, weekday } = dateParts(date);
  return `${month}월 ${day}일 (${weekday})`;
}

/** "2026-11-27" → "11월 27일 금요일" */
export function editionDate(date: string): string {
  const { month, day, weekday } = dateParts(date);
  return `${month}월 ${day}일 ${weekday}요일`;
}

/** 브리핑을 만든 시각(UTC ISO) → "오전 7:30" (한국 시간) */
export function publishedTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("ko-KR", {
    timeZone: "Asia/Seoul",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** 오늘 날짜(한국 시간) → "2026-11-29" */
export function todayKst(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
}

/** 오늘(한국 시간)부터 그날까지 며칠 남았는지. 오늘 0, 내일 1 */
export function daysUntil(date: string, now = new Date()): number {
  const toUtc = (d: string) => {
    const [y, m, day] = d.split("-").map(Number);
    return Date.UTC(y, m - 1, day);
  };
  return Math.round((toUtc(date) - toUtc(todayKst(now))) / 86_400_000);
}

/** 0 → "오늘", 1 → "내일", 5 → "D-5" */
export function dDayLabel(days: number): string {
  return days === 0 ? "오늘" : days === 1 ? "내일" : `D-${days}`;
}

/** 저장 시각(UTC ISO) → "11월 29일 오전 2:05" (한국 시간) */
export function shortDateTime(iso: string): string {
  return new Date(iso).toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
