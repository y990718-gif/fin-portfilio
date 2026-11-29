// 이슈·일정 탭: 워커가 1시간마다 고른 긴급 이슈(alerts)와 앞으로 120일 안의 일정(events).
// 일정 날짜는 공식 일정표·Yahoo Finance 예정일 그대로 보여 준다. AI 는 날짜를 만들지 않는다.
import { Kicker } from "../components/BriefingView";
import { Icon } from "../components/Icon";
import { ListSkeleton } from "../components/Skeleton";
import { InlineError } from "../components/Status";
import { api, useApi, type MarketEvent } from "../lib/api";
import { daysUntil, dDayLabel, shortDate, shortDateTime } from "../lib/format";

const KIND_LABEL: Record<MarketEvent["kind"], string> = {
  fomc: "FOMC",
  bok: "금통위",
  earnings: "실적",
};

function Alerts() {
  const state = useApi(() => api.alerts(20), "alerts");
  return (
    <section className="panel issues-alerts">
      <Kicker icon="flash" note="1시간마다 확인">
        긴급 이슈
      </Kicker>
      {state.status === "loading" && <ListSkeleton rows={3} label="긴급 이슈를 불러오는 중" />}
      {state.status === "error" && (
        <InlineError text="긴급 이슈를 불러오지 못했어요." onRetry={state.reload} />
      )}
      {state.status === "ready" &&
        (state.data.length === 0 ? (
          <p className="empty-note">
            아직 긴급 이슈가 없어요. CEO 교체, 실적 쇼크, 은행 파산처럼 큰 사건만 골라 바로 알려
            드려요.
          </p>
        ) : (
          <ol className="alert-list">
            {state.data.map((alert) => (
              <li key={alert.link}>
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
            ))}
          </ol>
        ))}
    </section>
  );
}

function Events() {
  const state = useApi(() => api.events(120), "events");
  return (
    <section className="panel issues-events">
      <Kicker icon="calendar" note="하루 전 오전 8시 알림">
        다가오는 일정
      </Kicker>
      {state.status === "loading" && <ListSkeleton rows={4} label="일정을 불러오는 중" />}
      {state.status === "error" && (
        <InlineError text="일정을 불러오지 못했어요." onRetry={state.reload} />
      )}
      {state.status === "ready" &&
        (state.data.length === 0 ? (
          <p className="empty-note">앞으로 120일 안에 잡힌 일정이 없어요.</p>
        ) : (
          <ol className="event-list">
            {state.data.map((event) => {
              const days = daysUntil(event.date);
              return (
                <li key={event.key} className={days <= 1 ? "is-soon" : undefined}>
                  <span className="dday">{dDayLabel(days)}</span>
                  <div className="event-body">
                    <p className="event-when">
                      {shortDate(event.date)}
                      {event.time_label && ` · ${event.time_label}`}
                    </p>
                    <h3>
                      <span className={`category kind-${event.kind}`}>
                        {KIND_LABEL[event.kind]}
                      </span>
                      {event.title}
                    </h3>
                    {event.note && (
                      <p className="event-note">
                        {event.note}
                        {event.estimated && " · 날짜 미확정"}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        ))}
      <p className="caption">
        FOMC 는 연준, 금통위는 한국은행 공식 일정 · 실적 발표일은 Yahoo Finance 예정일 (회사
        사정으로 바뀔 수 있음)
      </p>
    </section>
  );
}

/** 이슈·일정 탭: GPT 가 고른 긴급 이슈와 공식 일정 */
export function IssuesPage() {
  return (
    <>
      <header className="page-title">
        <h1>이슈·일정</h1>
        <p>긴급 이슈는 확인하는 대로, 일정은 하루 전에 알림으로 보내 드려요</p>
      </header>
      <div className="issues-grid">
        <Alerts />
        <Events />
      </div>
    </>
  );
}
