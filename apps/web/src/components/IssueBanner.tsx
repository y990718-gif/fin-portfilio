import { useState } from "react";
import { Link } from "react-router";

import { api, useApi } from "../lib/api";
import { daysUntil, dDayLabel } from "../lib/format";
import { Icon } from "./Icon";

// 하루 안의 긴급 이슈와 이틀 안의 일정을 위쪽 한 줄씩으로 알린다. 누르면 이슈·일정 탭
const ALERT_HOURS = 24;
const EVENT_DAYS = 2;

/** 위쪽 알림 띠. 보여 줄 긴급 이슈·일정이 없으면 아무것도 그리지 않는다 */
export function IssueBanner() {
  const alerts = useApi(() => api.alerts(3), "banner-alerts");
  const events = useApi(() => api.events(EVENT_DAYS), "banner-events");
  // 화면을 연 시각 기준으로 한 번만 잰다
  const [since] = useState(() => Date.now() - ALERT_HOURS * 3_600_000);

  const rows = [
    ...(alerts.status === "ready" ? alerts.data : [])
      .filter((a) => new Date(a.created_at).getTime() >= since)
      .map((a) => ({ key: a.link, tag: `긴급 · ${a.category}`, text: a.headline, tone: "urgent" })),
    ...(events.status === "ready" ? events.data : []).map((e) => ({
      key: e.key,
      tag: dDayLabel(daysUntil(e.date)),
      text: e.time_label ? `${e.title} · ${e.time_label}` : e.title,
      tone: "event",
    })),
  ];
  if (rows.length === 0) return null;

  return (
    <Link to="/issues" className="issue-banner" aria-label="이슈·일정 탭에서 자세히 보기">
      <ul>
        {rows.map((row) => (
          <li key={row.key} className={row.tone}>
            <Icon name={row.tone === "urgent" ? "flash" : "calendar"} />
            <b>{row.tag}</b>
            <span>{row.text}</span>
          </li>
        ))}
      </ul>
      <Icon name="chevron" />
    </Link>
  );
}
