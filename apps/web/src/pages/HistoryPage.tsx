// 지난 브리핑 탭: 코스피 막대 달력, 날짜로 찾기, 달별 목록을 20개씩 이어 불러오기(무한 스크롤).
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";

import { Icon } from "../components/Icon";
import { MarketCalendar } from "../components/MarketCalendar";
import { Bone, ListSkeleton } from "../components/Skeleton";
import { ErrorMessage } from "../components/Status";
import { api, useApi, type BriefingSummary } from "../lib/api";
import { dateParts, direction, formatPctArrow, shortDate } from "../lib/format";

const PAGE = 20;

/** 목록을 "2026년 11월" 처럼 달별로 묶는다. API 가 최신순으로 주므로 순서는 그대로 둔다. */
function byMonth(items: BriefingSummary[]) {
  const months = new Map<string, BriefingSummary[]>();
  for (const item of items) {
    const { year, month } = dateParts(item.date);
    const key = `${year}년 ${month}월`;
    months.set(key, [...(months.get(key) ?? []), item]);
  }
  return [...months];
}

/** 날짜로 바로 가기. 그날 브리핑이 없으면(주말·휴일) 앞뒤 날짜를 알려 준다 */
function DateJump({ first, last }: { first: string | null; last: string | null }) {
  const navigate = useNavigate();
  const [date, setDate] = useState(last ?? "");
  const [nearest, setNearest] = useState<{ before: string | null; after: string | null } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  async function go(event: FormEvent) {
    event.preventDefault();
    if (!date) return;
    setBusy(true);
    setNearest(null);
    try {
      const found = await api.nearestBriefings(date);
      if (found.exact) navigate(`/briefings/${date}`);
      else setNearest(found);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="date-jump" onSubmit={go}>
      <label htmlFor="jump-date">날짜로 찾기</label>
      <div className="date-jump-row">
        <input
          id="jump-date"
          type="date"
          value={date}
          min={first ?? undefined}
          max={last ?? undefined}
          onChange={(e) => setDate(e.target.value)}
          required
        />
        <button type="submit" disabled={busy || !date}>
          열기
        </button>
      </div>
      {nearest && (
        <p className="jump-miss" role="status">
          {shortDate(date)}에는 브리핑이 없어요 (주말·휴일).
          {nearest.before && (
            <Link to={`/briefings/${nearest.before}`}>앞날 {shortDate(nearest.before)}</Link>
          )}
          {nearest.after && (
            <Link to={`/briefings/${nearest.after}`}>다음 날 {shortDate(nearest.after)}</Link>
          )}
        </p>
      )}
    </form>
  );
}

/**
 * 지난 브리핑 목록. 20개씩 이어 붙이고, 끝에 닿으면 저절로 다음 쪽을 부른다.
 * 다음 쪽 기준(cursor)은 ref 에 둔다. 늦게 도착한 스크롤 신호가 옛 기준으로 같은 쪽을 다시 부르지 않게
 */
function useBriefingPages() {
  const [items, setItems] = useState<BriefingSummary[]>([]);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const busy = useRef(false);
  const cursor = useRef<string | undefined>(undefined);
  const finished = useRef(false);

  const more = useCallback(async () => {
    if (busy.current || finished.current) return;
    busy.current = true;
    setLoading(true);
    try {
      const page = await api.briefings(PAGE, cursor.current);
      cursor.current = page.at(-1)?.date ?? cursor.current;
      setItems((prev) => {
        const seen = new Set(prev.map((item) => item.date));
        return [...prev, ...page.filter((item) => !seen.has(item.date))];
      });
      if (page.length < PAGE) {
        finished.current = true;
        setDone(true);
      }
    } catch (e) {
      setError(e as Error);
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, []);

  // 실패한 쪽을 다시 부른다 (다시 시도 버튼, 인터넷이 다시 연결될 때)
  const retry = useCallback(() => {
    setError(null);
    void more();
  }, [more]);

  // 인터넷이 끊겨 실패했다면 다시 연결될 때 저절로 이어 부른다
  useEffect(() => {
    if (!error) return;
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [error, retry]);

  return { items, done, loading, error, more, retry };
}

/** 지난 브리핑 탭: 코스피 등락 막대, 날짜로 찾기, 달별 목록(무한 스크롤) */
export function HistoryPage() {
  const range = useApi(api.briefingRange, "range");
  const chart = useApi(() => api.briefings(60), "history-chart");
  const { items, done, loading, error, more, retry } = useBriefingPages();
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    more();
  }, [more]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || done) return;
    // 목록 끝에 닿기 400px 전에 미리 다음 쪽을 부른다
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && more(), {
      rootMargin: "400px",
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [more, done]);

  return (
    <>
      <header className="page-title history-title">
        <div>
          <h1>지난 브리핑</h1>
          {range.status === "ready" && <p>지금까지 {range.data.count}번의 아침</p>}
        </div>
        {range.status === "ready" && <DateJump first={range.data.first} last={range.data.last} />}
      </header>
      {chart.status === "loading" && (
        <div className="calendar" aria-hidden="true">
          <Bone h={176} onPanel />
        </div>
      )}
      {chart.status === "ready" && chart.data.length > 0 && <MarketCalendar items={chart.data} />}

      {byMonth(items).map(([month, list]) => (
        <section key={month} className="archive-month">
          <h2>{month}</h2>
          <ul className="archive">
            {list.map((item) => {
              const { day, weekday } = dateParts(item.date);
              return (
                <li key={item.date}>
                  <Link to={`/briefings/${item.date}`} className="archive-item">
                    <span className="archive-date">
                      <b>{day}</b>
                      {weekday}
                    </span>
                    <span className="archive-body">
                      <span className={item.headline ? "archive-headline" : "archive-headline dim"}>
                        {item.headline ?? "AI 요약 없이 원자료만 있는 날"}
                      </span>
                      {item.market && item.market.length > 0 && (
                        <span className="archive-market">
                          {item.market.map((m) => (
                            <span key={m.ticker}>
                              {m.name}{" "}
                              <b className={direction(m.change_pct)}>
                                {formatPctArrow(m.change_pct)}
                              </b>
                            </span>
                          ))}
                        </span>
                      )}
                    </span>
                    <Icon name="chevron" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {error && <ErrorMessage error={error} onRetry={retry} />}
      {!done && !error && (
        <div ref={sentinel} className="load-more">
          {loading ? (
            <ListSkeleton
              rows={items.length ? 2 : 6}
              label={items.length ? "더 불러오는 중" : "지난 브리핑을 불러오는 중"}
            />
          ) : (
            <button type="button" className="secondary" onClick={more}>
              더 보기
            </button>
          )}
        </div>
      )}
      {done && items.length > 0 && <p className="status end-note">처음 브리핑까지 다 봤어요.</p>}
    </>
  );
}
