// 지난 브리핑 탭의 코스피 등락 막대. 막대를 누르거나 화살표로 옮겨 그날 브리핑으로 간다.
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Link, useNavigate } from "react-router";

import type { BriefingSummary } from "../lib/api";
import { barPath, niceLimit, useWidth } from "../lib/chart";
import { axisDate, dateParts, direction, formatPctArrow, shortDate } from "../lib/format";
import { Icon } from "./Icon";

const HEIGHT = 150; // 가로축 글자 자리까지 포함
const PAD = { top: 10, right: 2, bottom: 22, left: 42 };

/** 지난 브리핑별 코스피 등락률 막대. 크게 움직인 날을 찾아 그날 브리핑을 연다 */
export function MarketCalendar({ items }: { items: BriefingSummary[] }) {
  const navigate = useNavigate();
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const pointerType = useRef("mouse");

  // 왼쪽이 오래된 날. 코스피 값이 없는 날도 자리는 남겨 날짜 간격을 지킨다
  const days = [...items].reverse().map((item) => ({
    item,
    kospi: item.market?.find((m) => m.ticker === "^KS11"),
    usd: item.market?.find((m) => m.ticker === "KRW=X"),
  }));
  if (!days.some((d) => d.kospi)) return null;

  const n = days.length;
  const plotW = Math.max(width - PAD.left - PAD.right, 1);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const colW = plotW / n;
  const barW = Math.max(2, Math.min(24, colW - 2));
  const limit = niceLimit(Math.max(...days.map((d) => Math.abs(d.kospi?.change_pct ?? 0)), 0.5));
  const base = PAD.top + plotH / 2;
  const yOf = (pct: number) =>
    base - (Math.max(-limit, Math.min(limit, pct)) / limit) * (plotH / 2);
  const colX = (i: number) => PAD.left + i * colW;
  // 달이 바뀌는 날에 "11월" 표시. 양 끝 날짜 글자와 겹치면 뺀다
  const monthMarks = days.flatMap((d, i) => {
    const prev = days[i - 1];
    if (!prev || dateParts(prev.item.date).month === dateParts(d.item.date).month) return [];
    const x = colX(i) + colW / 2;
    return x - PAD.left > 40 && PAD.left + plotW - x > 40
      ? [{ x, label: `${dateParts(d.item.date).month}월` }]
      : [];
  });

  function indexAt(event: PointerEvent<SVGSVGElement>): number {
    const rect = event.currentTarget.getBoundingClientRect();
    const i = Math.floor((event.clientX - rect.left - PAD.left) / colW);
    return Math.max(0, Math.min(n - 1, i));
  }

  function open(i: number) {
    navigate(`/briefings/${days[i].item.date}`);
  }

  // 마우스는 누르면 바로 열고, 손가락은 처음엔 값을 보여 주고 같은 막대를 한 번 더 누르면 연다
  function down(event: PointerEvent<SVGSVGElement>) {
    pointerType.current = event.pointerType;
    const i = indexAt(event);
    if (event.pointerType !== "mouse" && i === active) open(i);
    else setActive(i);
  }

  function key(event: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step) {
      event.preventDefault();
      setActive((i) => Math.max(0, Math.min(n - 1, (i ?? n - 1) + step)));
    } else if (event.key === "Enter" && active !== null) {
      open(active);
    } else if (event.key === "Escape") {
      setActive(null);
    }
  }

  const day = active !== null ? days[active] : null;
  const shown = day ?? days[n - 1];

  return (
    <section className="calendar">
      <h2 className="kicker">
        <Icon name="stocks" />
        코스피 등락률
        <span className="kicker-note">브리핑 {n}일 · 막대를 누르면 그날 브리핑</span>
      </h2>
      <div
        ref={ref}
        className="calendar-plot"
        tabIndex={0}
        role="group"
        aria-label={`브리핑 ${n}일의 코스피 등락률 막대. 좌우 화살표로 날짜를 고르고 Enter 로 열어요`}
        onKeyDown={key}
        onBlur={() => setActive(null)}
      >
        {width > 0 && (
          <svg
            width={width}
            height={HEIGHT}
            onPointerDown={down}
            onPointerMove={(e) => e.pointerType === "mouse" && setActive(indexAt(e))}
            onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
            onClick={() => pointerType.current === "mouse" && active !== null && open(active)}
          >
            {[limit, 0, -limit].map((t) => (
              <g key={t}>
                <line
                  className={t === 0 ? "baseline" : "grid"}
                  x1={PAD.left}
                  x2={PAD.left + plotW}
                  y1={yOf(t)}
                  y2={yOf(t)}
                />
                <text
                  className="axis"
                  x={PAD.left - 6}
                  y={yOf(t)}
                  textAnchor="end"
                  dominantBaseline="middle"
                >
                  {t > 0 ? `+${t}%` : t < 0 ? `−${-t}%` : "0"}
                </text>
              </g>
            ))}
            {day && (
              <rect
                className="column-hover"
                x={colX(active!)}
                y={PAD.top}
                width={colW}
                height={plotH}
              />
            )}
            {days.map((d, i) =>
              d.kospi ? (
                <path
                  key={d.item.date}
                  className={`bar ${direction(d.kospi.change_pct)}`}
                  d={barPath(
                    colX(i) + (colW - barW) / 2,
                    barW,
                    base,
                    yOf(d.kospi.change_pct),
                    Math.min(3, barW / 2),
                  )}
                />
              ) : null,
            )}
            <text className="axis" x={PAD.left} y={HEIGHT - 6}>
              {axisDate(days[0].item.date)}
            </text>
            {monthMarks.map((m) => (
              <text key={m.label} className="axis" x={m.x} y={HEIGHT - 6} textAnchor="middle">
                {m.label}
              </text>
            ))}
            <text className="axis" x={PAD.left + plotW} y={HEIGHT - 6} textAnchor="end">
              {axisDate(days[n - 1].item.date)}
            </text>
          </svg>
        )}
      </div>
      {/* 고른 날(없으면 가장 최근 날)의 값. 막대를 가리지 않게 그래프 아래에 둔다 */}
      <p className="calendar-readout" aria-live="polite">
        <span className="tip-date">{shortDate(shown.item.date)}</span>
        {shown.kospi && (
          <span>
            코스피{" "}
            <b className={direction(shown.kospi.change_pct)}>
              {formatPctArrow(shown.kospi.change_pct)}
            </b>
          </span>
        )}
        {shown.usd && (
          <span>
            원/달러{" "}
            <b className={direction(shown.usd.change_pct)}>
              {formatPctArrow(shown.usd.change_pct)}
            </b>
          </span>
        )}
        <Link to={`/briefings/${shown.item.date}`} className="tip-link">
          브리핑 보기
          <Icon name="chevron" />
        </Link>
      </p>
    </section>
  );
}
