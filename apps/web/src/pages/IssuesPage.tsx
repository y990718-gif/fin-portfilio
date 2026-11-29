// 이슈·일정 탭: 다음 일정(크게) · 긴급 이슈와 알림 기준 · 월 달력 · 다가오는 일정 목록 (Claude Design '이슈·일정 다시 짜기' 시안).
// 일정 날짜는 공식 일정표·Yahoo Finance 예정일 그대로 보여 준다. AI 는 날짜를 만들지 않고 긴급 이슈를 고르기만 한다.
// 발표 48시간 전부터는 남은 시간을 1초마다 흘려 보여 주고, 생중계·IR 페이지는 API 가 붙인 공식 주소로만 건다.
import { useState } from "react";

import { Kicker } from "../components/BriefingView";
import { Icon } from "../components/Icon";
import { Bone, ListSkeleton } from "../components/Skeleton";
import { InlineError } from "../components/Status";
import { api, useApi, type Alert, type MarketEvent } from "../lib/api";
import { useNow } from "../lib/clock";
import { dateParts, daysUntil, dDayLabel, shortDate, shortDateTime, todayKst } from "../lib/format";

const KIND_LABEL: Record<MarketEvent["kind"], string> = {
  fomc: "FOMC",
  bok: "금통위",
  earnings: "실적",
};

type KindFilter = "all" | "rate" | "earnings";

const FILTERS: { key: KindFilter; label: string }[] = [
  { key: "all", label: "전체" },
  { key: "rate", label: "금리 결정" },
  { key: "earnings", label: "실적" },
];

// 긴급 이슈로 고르는 일 (apps/api issues.WATCH_PROMPT 와 같은 기준을 쉬운 말로)
const WATCH_KINDS = [
  "CEO 사임·선임",
  "예상 밖 실적",
  "금리·정책 깜짝 결정",
  "시장 급변",
  "대형 인수합병·파산",
  "전쟁·제재",
  "은행 파산·금융사고",
];

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

// 남은 시간을 흘려 보여 주기 시작하는 때: 발표 48시간 전 (하루 전날 아침에도 보이게)
const COUNTDOWN_MS = 48 * 3_600_000;
// 중계가 시작된 뒤 이만큼은 "생중계 중"으로 둔다 (FOMC 기자회견·실적 컨퍼런스콜은 보통 1시간 안팎)
const LIVE_MS = 90 * 60_000;

type Clock = { kind: "count"; label: string; left: number } | { kind: "live"; label: string };

function watchName(event: MarketEvent): string {
  return event.kind === "earnings" ? "컨퍼런스콜" : "기자회견";
}

/**
 * 지금 보여 줄 시계. 시각을 아는 일정(발표 at·중계 watch_at)만 해당한다.
 * 다음 시각이 48시간 안이면 남은 시간, 중계가 시작된 뒤 90분은 생중계 중, 그 밖에는 null
 */
function clockOf(event: MarketEvent, now: number): Clock | null {
  const moments = [
    event.at && { label: event.kind === "fomc" ? "금리 발표" : "발표", at: Date.parse(event.at) },
    event.watch_at && { label: watchName(event), at: Date.parse(event.watch_at) },
  ].filter((m): m is { label: string; at: number } => Boolean(m));
  const next = moments.sort((a, b) => a.at - b.at).find((m) => m.at > now);
  if (next) {
    return next.at - now <= COUNTDOWN_MS
      ? { kind: "count", label: next.label, left: next.at - now }
      : null;
  }
  const watch = event.watch_at ? Date.parse(event.watch_at) : null;
  return watch !== null && now - watch < LIVE_MS ? { kind: "live", label: watchName(event) } : null;
}

/** 남은 밀리초 → "13:42:07", 하루가 넘으면 "1일 03:12:45" */
function formatLeft(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hms = [Math.floor(total / 3600) % 24, Math.floor(total / 60) % 60, total % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  const days = Math.floor(total / 86_400);
  return days ? `${days}일 ${hms}` : hms;
}

/** 발표·중계까지 남은 시간을 1초마다 바꿔 보여 준다. 부모가 1분 시계로 48시간 안의 일정만 골라 넘긴다 */
function Countdown({ event, compact = false }: { event: MarketEvent; compact?: boolean }) {
  const now = useNow(1000);
  const clock = clockOf(event, now);
  if (!clock) return null;
  if (clock.kind === "live") {
    return (
      <span className="countdown is-live">
        <i className="live-dot" aria-hidden="true" />
        {compact ? "생중계 중" : `${clock.label} 생중계 중`}
      </span>
    );
  }
  // 1초마다 읽어 주지 않게 timer 로 두고, 이름에만 남은 시간을 담는다
  return (
    <span
      className="countdown"
      role="timer"
      aria-label={`${clock.label}까지 ${formatLeft(clock.left)}`}
    >
      {!compact && <small>{clock.label}까지</small>}
      <b>{formatLeft(clock.left)}</b>
    </span>
  );
}

/** 공식 생중계·IR 페이지로 가는 버튼. 중계 시작 시각을 알면 함께 적는다 */
function WatchLink({ event }: { event: MarketEvent }) {
  return (
    <a className="watch-link" href={event.watch_url} target="_blank" rel="noopener noreferrer">
      <span>
        {event.company ? `${event.company} ${event.watch_label}` : event.watch_label}
        {event.watch_at && (
          <small>
            {watchName(event)} {shortDateTime(event.watch_at)}
          </small>
        )}
      </span>
      <Icon name="external" />
    </a>
  );
}

function isRate(event: MarketEvent): boolean {
  return event.kind !== "earnings";
}

function matches(event: MarketEvent, filter: KindFilter): boolean {
  return filter === "all" || (filter === "rate" ? isRate(event) : !isRate(event));
}

/** 카드·달력에 쓰는 짧은 이름: 회사 이름, 없으면 FOMC·금통위 */
function shortName(event: MarketEvent): string {
  return event.company ?? KIND_LABEL[event.kind];
}

/** "2027-01" 에서 n 달 앞뒤 */
function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** 일요일부터 시작하는 달력 칸. 앞뒤 빈칸은 null */
function monthCells(month: string): (string | null)[] {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = Array(first).fill(null);
  for (let d = 1; d <= days; d++) cells.push(`${month}-${String(d).padStart(2, "0")}`);
  while (cells.length % 7) cells.push(null);
  return cells;
}

/** 하루 전 알림 안내. 알림은 전날 오전 8시(REMIND_CRON)에 나간다 */
function reminderText(date: string, days: number): string {
  if (days <= 0) return "오늘이에요";
  if (days === 1) return "내일이에요 · 오늘 오전 8시 알림";
  const [y, m, d] = date.split("-").map(Number);
  const before = new Date(Date.UTC(y, m - 1, d - 1));
  return `${before.getUTCMonth() + 1}월 ${before.getUTCDate()}일 오전 8시에 알려 드려요`;
}

/** 다음 긴급 이슈 확인 시각 (07~23시 매시 5분, WATCH_CRON) */
function nextWatch(now: number): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(now));
  const hour = Number(parts.find((p) => p.type === "hour")?.value);
  const minute = Number(parts.find((p) => p.type === "minute")?.value);
  let next = minute < 5 ? hour : hour + 1;
  let tomorrow = false;
  if (next < 7) next = 7;
  if (next > 23) {
    next = 7;
    tomorrow = true;
  }
  const label = `${next < 12 ? "오전" : "오후"} ${next % 12 || 12}:05`;
  return tomorrow ? `내일 ${label}` : label;
}

/** 다음 일정 한 건을 크게, 그다음 세 건은 작게 */
function NextEvent({ events, now }: { events: MarketEvent[]; now: number }) {
  const [first, ...rest] = events;
  if (!first) {
    return (
      <section className="panel next-event">
        <Kicker icon="calendar">다음 일정</Kicker>
        <p className="empty-note">앞으로 120일 안에 잡힌 일정이 없어요.</p>
      </section>
    );
  }
  const days = daysUntil(first.date, new Date(now));
  const clock = clockOf(first, now);
  return (
    <section className="panel next-event" aria-labelledby="next-event-title">
      <Kicker icon="calendar">다음 일정</Kicker>
      <div className="next-main">
        <span className={days <= 1 ? "next-dday is-soon" : "next-dday"}>{dDayLabel(days)}</span>
        <div>
          <p className="next-when">
            {shortDate(first.date)}
            {first.time_label && ` · ${first.time_label}`}
          </p>
          <h2 id="next-event-title">
            <span className={`kind-tag ${isRate(first) ? "is-rate" : ""}`}>
              {KIND_LABEL[first.kind]}
            </span>
            {first.title}
          </h2>
          <p className="next-note">
            {first.note && `${first.note} · `}
            {reminderText(first.date, days)}
          </p>
          {(clock || first.watch_url) && (
            <div className="next-watch">
              {clock && <Countdown event={first} />}
              {first.watch_url && <WatchLink event={first} />}
            </div>
          )}
        </div>
      </div>
      {rest.length > 0 && (
        <div className="next-after">
          <p>그다음</p>
          <ul>
            {rest.slice(0, 3).map((event) => {
              const { month, day } = dateParts(event.date);
              return (
                <li key={event.key}>
                  <b>
                    {month}/{day} · {dDayLabel(daysUntil(event.date, new Date(now)))}
                  </b>
                  <span>
                    {shortName(event)}
                    {event.kind === "earnings" ? " 실적" : ""}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

function AlertItem({ alert }: { alert: Alert }) {
  return (
    <li>
      <p className="alert-meta">
        <span className="category urgent">{alert.category}</span>
        <time dateTime={alert.created_at}>{shortDateTime(alert.created_at)}</time>
      </p>
      <h3>{alert.headline}</h3>
      <p className="alert-why">{alert.why}</p>
      <a className="article-link" href={alert.link} target="_blank" rel="noreferrer">
        원문 · {alert.source}
        <Icon name="external" />
      </a>
    </li>
  );
}

/** 긴급 이슈: 최근 것 세 건과 알림 기준. 기준은 늘 아래에 붙어 있어 이슈가 적어도 칸이 비지 않는다 */
function Alerts({ now }: { now: number }) {
  const state = useApi(() => api.alerts(20), "alerts");
  const [all, setAll] = useState(false);
  const week =
    state.status === "ready"
      ? state.data.filter((a) => now - Date.parse(a.created_at) < 7 * 86_400_000)
      : [];
  return (
    <section className="panel issues-alerts" aria-labelledby="alerts-title">
      <h2 className="kicker" id="alerts-title">
        <Icon name="flash" />
        긴급 이슈
        {state.status === "ready" && <span className="kicker-note">최근 7일 {week.length}건</span>}
      </h2>
      {state.status === "loading" && <ListSkeleton rows={2} label="긴급 이슈를 불러오는 중" />}
      {state.status === "error" && (
        <InlineError text="긴급 이슈를 불러오지 못했어요." onRetry={state.reload} />
      )}
      {state.status === "ready" &&
        (state.data.length === 0 ? (
          <p className="empty-note">
            아직 긴급 이슈가 없어요. 아래 같은 큰 사건만 골라 바로 알려 드려요.
          </p>
        ) : (
          <>
            <ol className="alert-list">
              {(all ? state.data : state.data.slice(0, 3)).map((alert) => (
                <AlertItem key={alert.link} alert={alert} />
              ))}
            </ol>
            {state.data.length > 3 && (
              <button type="button" className="link-button" onClick={() => setAll((v) => !v)}>
                {all ? "최근 3건만 보기" : `지난 이슈 ${state.data.length - 3}건 더 보기`}
              </button>
            )}
          </>
        ))}
      <div className="watch-rules">
        <p className="watch-title">이런 일이 생기면 바로 알려 드려요</p>
        <ul>
          {WATCH_KINDS.map((kind) => (
            <li key={kind}>{kind}</li>
          ))}
        </ul>
        <p className="watch-note">
          07~23시 매시 5분 확인 · 다음 확인 {nextWatch(now)} · 같은 사건은 한 번만
        </p>
      </div>
    </section>
  );
}

/** 월 달력: 날마다 일정 이름표(좁은 화면은 점). 일정이 있는 날을 누르면 그날 일정만 목록에 남는다 */
function EventCalendar({
  events,
  month,
  onMonth,
  filter,
  onFilter,
  day,
  onDay,
  today,
}: {
  events: MarketEvent[];
  month: string;
  onMonth: (month: string) => void;
  filter: KindFilter;
  onFilter: (filter: KindFilter) => void;
  day: string | null;
  onDay: (day: string | null) => void;
  today: string;
}) {
  const shown = events.filter((e) => matches(e, filter));
  const byDay = new Map<string, MarketEvent[]>();
  for (const event of shown) byDay.set(event.date, [...(byDay.get(event.date) ?? []), event]);
  const { year, month: m } = dateParts(`${month}-01`);
  return (
    <section className="panel event-calendar" aria-labelledby="calendar-title">
      <div className="cal-head">
        <div className="cal-nav">
          <button
            type="button"
            className="icon-button"
            aria-label="이전 달"
            onClick={() => onMonth(shiftMonth(month, -1))}
          >
            <Icon name="back" />
          </button>
          <h2 id="calendar-title">
            {year}년 {m}월
          </h2>
          <button
            type="button"
            className="icon-button flip"
            aria-label="다음 달"
            onClick={() => onMonth(shiftMonth(month, 1))}
          >
            <Icon name="back" />
          </button>
        </div>
        <div className="cal-filter board-tabs" role="group" aria-label="일정 종류">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={f.key === filter}
              onClick={() => onFilter(f.key)}
            >
              {f.label}
              <span className="num">{events.filter((e) => matches(e, f.key)).length}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="cal-grid" role="group" aria-label={`${year}년 ${m}월 일정`}>
        {WEEKDAYS.map((w, i) => (
          <span key={w} className={`cal-weekday${i === 0 ? " sun" : i === 6 ? " sat" : ""}`}>
            {w}
          </span>
        ))}
        {monthCells(month).map((iso, i) => {
          if (!iso)
            return <span key={`blank-${i}`} className="cal-cell is-blank" aria-hidden="true" />;
          const list = byDay.get(iso) ?? [];
          const weekday = i % 7;
          const classes = [
            "cal-cell",
            list.length && "has-events",
            iso === today && "is-today",
            iso === day && "is-picked",
            iso < today && "is-past",
            weekday === 0 && "sun",
            weekday === 6 && "sat",
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <button
              key={iso}
              type="button"
              className={classes}
              disabled={list.length === 0}
              aria-pressed={iso === day}
              aria-label={`${Number(iso.slice(8))}일 ${list.length ? `일정 ${list.length}건` : "일정 없음"}`}
              onClick={() => onDay(iso === day ? null : iso)}
            >
              <span className="cal-day">{Number(iso.slice(8))}</span>
              {/* 넓은 화면은 이름표 두 개까지, 좁은 화면은 점 */}
              <span className="cal-tags">
                {list.slice(0, 2).map((event) => (
                  <span key={event.key} className={`cal-tag ${isRate(event) ? "is-rate" : ""}`}>
                    {shortName(event)}
                  </span>
                ))}
                {list.length > 2 && <span className="cal-more">+{list.length - 2}</span>}
              </span>
              <span className="cal-dots" aria-hidden="true">
                {list.slice(0, 3).map((event) => (
                  <i key={event.key} className={isRate(event) ? "is-rate" : ""} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
      <p className="cal-legend">
        <span>
          <i className="is-rate" />
          금리 결정
        </span>
        <span>
          <i />
          실적
        </span>
      </p>
    </section>
  );
}

/** 다가오는 일정 목록 (달별로 묶음). PC 는 달력과 높이를 맞추고 안에서 스크롤한다 */
function EventList({
  events,
  filter,
  day,
  onClearDay,
  now,
}: {
  events: MarketEvent[];
  filter: KindFilter;
  day: string | null;
  onClearDay: () => void;
  now: number;
}) {
  const shown = events.filter((e) => matches(e, filter) && (!day || e.date === day));
  const groups = new Map<string, MarketEvent[]>();
  for (const event of shown) {
    const key = event.date.slice(0, 7);
    groups.set(key, [...(groups.get(key) ?? []), event]);
  }
  const thisYear = todayKst(new Date(now)).slice(0, 4);
  return (
    <section className="panel event-list-panel" aria-labelledby="event-list-title">
      <h2 className="kicker" id="event-list-title">
        <Icon name="calendar" />
        {day ? `${shortDate(day)} 일정` : `다가오는 일정 ${shown.length}건`}
        {day && (
          <button type="button" className="link-button kicker-note" onClick={onClearDay}>
            전체 보기
          </button>
        )}
      </h2>
      <div className="event-scroll">
        {shown.length === 0 && <p className="empty-note">이 조건에 맞는 일정이 없어요.</p>}
        {[...groups].map(([key, list]) => {
          const [y, m] = key.split("-");
          return (
            <section key={key} className="event-month">
              <h3>
                {y !== thisYear && `${y}년 `}
                {Number(m)}월 · {list.length}건
              </h3>
              <ol>
                {list.map((event) => {
                  const { day: d, weekday } = dateParts(event.date);
                  const days = daysUntil(event.date, new Date(now));
                  const row = (
                    <>
                      <span className="ev-date">
                        <b>{d}</b>
                        <small>{weekday}</small>
                      </span>
                      <span className="ev-body">
                        <span className={`kind-tag ${isRate(event) ? "is-rate" : ""}`}>
                          {KIND_LABEL[event.kind]}
                        </span>
                        <b>{event.title}</b>
                        <small>
                          {[event.time_label, event.note].filter(Boolean).join(" · ")}
                          {event.estimated && " · 날짜 미확정"}
                        </small>
                      </span>
                      <span className="ev-side">
                        {clockOf(event, now) ? (
                          <Countdown event={event} compact />
                        ) : (
                          <span className="dday">{dDayLabel(days)}</span>
                        )}
                        {event.watch_url && <Icon name="external" />}
                      </span>
                    </>
                  );
                  // 보러 갈 곳(생중계·IR)이 있으면 줄 전체가 그 페이지로 가는 링크다
                  return (
                    <li key={event.key} className={days <= 1 ? "is-soon" : undefined}>
                      {event.watch_url ? (
                        <a
                          className="ev-row"
                          href={event.watch_url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {row}
                          <span className="sr-only">{event.watch_label} 새 창으로 열기</span>
                        </a>
                      ) : (
                        <div className="ev-row">{row}</div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
      </div>
      <p className="caption">
        FOMC 는 연준, 금통위는 한국은행 공식 일정 · 실적 발표일은 Yahoo Finance 예정일
      </p>
    </section>
  );
}

/** 이슈·일정 탭: 위는 다음 일정·긴급 이슈, 아래는 달력·목록 */
export function IssuesPage() {
  const now = useNow(60_000);
  const state = useApi(() => api.events(120), "events");
  const [month, setMonth] = useState<string | null>(null);
  const [filter, setFilter] = useState<KindFilter>("all");
  const [day, setDay] = useState<string | null>(null);
  const today = todayKst(new Date(now));
  const events = state.status === "ready" ? state.data : [];
  // 처음에는 다음 일정이 있는 달을 보여 준다 (없으면 이번 달)
  const shownMonth = month ?? (events[0]?.date ?? today).slice(0, 7);

  return (
    <>
      <header className="page-title">
        <h1>이슈·일정</h1>
        <p>긴급 이슈는 확인하는 대로, 일정은 하루 전 오전 8시에 알림으로 보내 드려요</p>
      </header>
      <div className="issues-top">
        {state.status === "loading" && (
          <section className="panel next-event" aria-hidden="true">
            <Bone w={90} h={18} style={{ marginBottom: 14 }} />
            <Bone h={92} onPanel />
          </section>
        )}
        {state.status === "error" && (
          <section className="panel next-event">
            <InlineError text="일정을 불러오지 못했어요." onRetry={state.reload} />
          </section>
        )}
        {state.status === "ready" && <NextEvent events={events} now={now} />}
        <Alerts now={now} />
      </div>
      {state.status === "loading" && <ListSkeleton rows={4} label="일정을 불러오는 중" />}
      {state.status === "ready" && (
        <div className="issues-cal">
          <EventCalendar
            events={events}
            month={shownMonth}
            onMonth={(next) => {
              setMonth(next);
              setDay(null);
            }}
            filter={filter}
            onFilter={(next) => {
              setFilter(next);
              setDay(null);
            }}
            day={day}
            onDay={setDay}
            today={today}
          />
          <EventList
            events={events}
            filter={filter}
            day={day}
            onClearDay={() => setDay(null)}
            now={now}
          />
        </div>
      )}
    </>
  );
}
