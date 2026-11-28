import { Link } from "react-router";

import { Icon } from "../components/Icon";
import { MarketCalendar } from "../components/MarketCalendar";
import { ErrorMessage, Loading } from "../components/Status";
import { api, useApi, type BriefingSummary } from "../lib/api";
import { dateParts, direction, formatPctArrow } from "../lib/format";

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

export function HistoryPage() {
  const state = useApi(() => api.briefings(), "history");
  return (
    <>
      <header className="page-title">
        <h1>지난 브리핑</h1>
        {state.status === "ready" && <p>지금까지 {state.data.length}번의 아침</p>}
      </header>
      {state.status === "loading" && <Loading />}
      {state.status === "error" && <ErrorMessage error={state.error} />}
      {state.status === "ready" &&
        (state.data.length === 0 ? (
          <p className="status">아직 쌓인 브리핑이 없어요.</p>
        ) : (
          <>
            <MarketCalendar items={state.data} />
            {byMonth(state.data).map(([month, items]) => (
              <section key={month} className="archive-month">
                <h2>{month}</h2>
                <ul className="archive">
                  {items.map((item) => {
                    const { day, weekday } = dateParts(item.date);
                    return (
                      <li key={item.date}>
                        <Link to={`/briefings/${item.date}`} className="archive-item">
                          <span className="archive-date">
                            <b>{day}</b>
                            {weekday}
                          </span>
                          <span className="archive-body">
                            <span
                              className={
                                item.headline ? "archive-headline" : "archive-headline dim"
                              }
                            >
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
          </>
        ))}
    </>
  );
}
