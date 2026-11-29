// 시세 추이 그래프: 지표 카드 안 작은 추이선(Sparkline)과 시장 탭의 큰 그래프(QuoteChart).
// 기록은 /api/quotes/{ticker}/history 에서 받고, 지난 브리핑을 볼 때는 그날까지만 그린다.
// 화면에 들어오면 선이 왼쪽부터 그려지고 마지막 점이 뜬다 (움직임은 styles.css 의 .reveal 블록).
import { useState, type KeyboardEvent, type PointerEvent } from "react";

import { api, useApi, type Quote } from "../lib/api";
import { niceTicks, useWidth } from "../lib/chart";
import { useInView } from "../lib/motion";
import {
  axisDate,
  direction,
  formatChange,
  formatNumber,
  formatPct,
  formatPctArrow,
  shortDate,
} from "../lib/format";
import { PlotSkeleton } from "./Skeleton";
import { InlineError } from "./Status";

const HEIGHT = 200; // 가로축 글자 자리(PAD.bottom)까지 포함한 높이
const PAD = { top: 14, right: 54, bottom: 24, left: 2 };

/** 지난 브리핑을 볼 때는 그날까지의 기록만 쓴다 */
function upTo(history: Quote[], quote: Quote): Quote[] {
  return history.filter((p) => p.trade_date <= quote.trade_date);
}

/** 지표 띠 칸 안의 작은 추이선(최근 20거래일). 값은 칸의 큰 숫자가 보여 주므로 눈금은 없다 */
export function Sparkline({ quote }: { quote: Quote }) {
  const state = useApi(() => api.quoteHistory(quote.ticker), quote.ticker);
  const [ref, width] = useWidth<HTMLSpanElement>();
  const shown = useInView(ref);
  const points = state.status === "ready" ? upTo(state.data, quote).slice(-20) : [];
  const h = 28;
  let line = "";
  let end = { x: 0, y: 0 };
  if (width > 0 && points.length > 1) {
    const prices = points.map((p) => p.price);
    const min = Math.min(...prices);
    const span = Math.max(...prices) - min || 1;
    const xy = prices.map((v, i) => ({
      x: 4 + (i / (prices.length - 1)) * (width - 8),
      y: 4 + (1 - (v - min) / span) * (h - 8),
    }));
    line = xy.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    end = xy[xy.length - 1];
  }
  return (
    <span ref={ref} className={`spark reveal${shown ? " is-in" : ""}`} aria-hidden="true">
      {line && (
        <svg width={width} height={h}>
          {/* pathLength=1: 선 길이와 상관없이 0→1 로 그려 나간다 */}
          <path d={line} pathLength={1} className="spark-line m-draw" />
          <circle
            cx={end.x}
            cy={end.y}
            r={3}
            className={`spark-dot m-pop ${direction(quote.change)}`}
          />
        </svg>
      )}
    </span>
  );
}

/** 선택한 지표의 시세 흐름. 누르거나 끌면 그날 값을 보여 주고, 표로도 볼 수 있다 */
export function QuoteChart({ quote }: { quote: Quote }) {
  const state = useApi(() => api.quoteHistory(quote.ticker), quote.ticker);
  const [ref, width] = useWidth<HTMLDivElement>();
  const shown = useInView(ref);
  const [active, setActive] = useState<number | null>(null);
  const points = state.status === "ready" ? upTo(state.data, quote) : [];
  const n = points.length;

  const plotW = Math.max(width - PAD.left - PAD.right, 1);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const prices = points.map((p) => p.price);
  const { ticks, lo, hi, decimals } =
    n > 1
      ? niceTicks(Math.min(...prices), Math.max(...prices))
      : { ticks: [], lo: 0, hi: 1, decimals: 0 };
  const x = (i: number) => PAD.left + (n > 1 ? (i / (n - 1)) * plotW : plotW / 2);
  const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo || 1)) * plotH;

  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.price).toFixed(1)}`);
  const area = `${line.join(" ")} L${x(n - 1)},${PAD.top + plotH} L${x(0)},${PAD.top + plotH} Z`;
  const first = points[0];
  const periodPct = first && n > 1 ? ((quote.price - first.price) / first.price) * 100 : null;

  function pick(event: PointerEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const i = Math.round(((event.clientX - rect.left - PAD.left) / plotW) * (n - 1));
    setActive(Math.max(0, Math.min(n - 1, i)));
  }

  function move(event: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step) {
      event.preventDefault();
      setActive((i) => Math.max(0, Math.min(n - 1, (i ?? n - 1) + step)));
    } else if (event.key === "Escape") {
      setActive(null);
    }
  }

  const point = active !== null ? points[active] : null;
  const tipLeft = point ? Math.max(0, Math.min(x(active!) - 74, width - 148)) : 0;

  return (
    <figure className="chart">
      <figcaption className="chart-head">
        {/* 두 줄로 고정한다. 기록을 받기 전에도 같은 높이라 아래 표가 밀리지 않는다 */}
        <span className="chart-name">{quote.name}</span>
        <span className="chart-value">{formatNumber(quote.price, quote.digits)}</span>
        <span className="chart-period">
          {periodPct !== null ? (
            <>
              {n}거래일 전보다 <b className={direction(periodPct)}>{formatPctArrow(periodPct)}</b>
            </>
          ) : (
            "\u00a0"
          )}
        </span>
        <span className={`chart-change ${direction(quote.change)}`}>
          {formatChange(quote)} {formatPct(quote)}
        </span>
      </figcaption>

      <div
        ref={ref}
        className={`chart-plot reveal${shown ? " is-in" : ""}`}
        tabIndex={n > 1 ? 0 : undefined}
        role="group"
        aria-label={
          n > 1
            ? `${quote.name} 최근 ${n}거래일 시세 그래프. 좌우 화살표로 날짜를 옮겨요`
            : `${quote.name} 시세 그래프`
        }
        onKeyDown={move}
        onBlur={() => setActive(null)}
      >
        {state.status === "loading" && <PlotSkeleton />}
        {state.status === "error" && (
          <div className="chart-empty">
            <InlineError text="시세 기록을 불러오지 못했어요." onRetry={state.reload} />
          </div>
        )}
        {state.status === "ready" && n < 2 && (
          <p className="chart-empty">기록이 이틀 이상 쌓이면 그래프가 보여요.</p>
        )}
        {width > 0 && n > 1 && (
          // 지표를 바꾸면 새 svg 로 다시 그려 등장 움직임도 다시 돈다
          <svg
            key={quote.ticker}
            width={width}
            height={HEIGHT}
            onPointerDown={pick}
            onPointerMove={pick}
            onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
          >
            {ticks.map((t) => (
              <g key={t}>
                <line className="grid" x1={PAD.left} x2={PAD.left + plotW} y1={y(t)} y2={y(t)} />
                <text className="axis" x={PAD.left + plotW + 8} y={y(t)} dominantBaseline="middle">
                  {formatNumber(t, decimals)}
                </text>
              </g>
            ))}
            <text className="axis" x={x(0)} y={HEIGHT - 6}>
              {axisDate(first.trade_date)}
            </text>
            <text className="axis" x={x(n - 1)} y={HEIGHT - 6} textAnchor="end">
              {axisDate(points[n - 1].trade_date)}
            </text>
            <path className="chart-area m-rise" d={area} />
            <path className="chart-line m-draw" pathLength={1} d={line.join(" ")} />
            {point && (
              <line
                className="crosshair"
                x1={x(active!)}
                x2={x(active!)}
                y1={PAD.top}
                y2={PAD.top + plotH}
              />
            )}
            {/* 마지막 점은 늘 둔다. 누르는 동안 빼면 다시 나타날 때 등장 움직임이 또 돈다 */}
            <circle
              className={`chart-halo m-halo ${direction(quote.change)}`}
              cx={x(n - 1)}
              cy={y(quote.price)}
              r={4}
            />
            <circle
              className={`chart-dot m-pop ${direction(quote.change)}`}
              cx={x(n - 1)}
              cy={y(quote.price)}
              r={4}
            />
            {point && <circle className="chart-dot" cx={x(active!)} cy={y(point.price)} r={4} />}
          </svg>
        )}
        {point && (
          <div className="chart-tip" style={{ left: tipLeft }} aria-live="polite">
            <span className="tip-date">{shortDate(point.trade_date)}</span>
            <b>{formatNumber(point.price, point.digits)}</b>
            <span className={direction(point.change)}>{formatPct(point)}</span>
          </div>
        )}
      </div>

      {/* 기록이 오기 전에도 자리를 지켜 높이가 바뀌지 않게 한다 */}
      <details className="chart-table">
        <summary>숫자로 보기</summary>
        {n > 1 && (
          <table>
            <thead>
              <tr>
                <th scope="col">날짜</th>
                <th scope="col">종가</th>
                <th scope="col">등락률</th>
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((p) => (
                <tr key={p.trade_date}>
                  <th scope="row">{shortDate(p.trade_date)}</th>
                  <td>{formatNumber(p.price, p.digits)}</td>
                  <td className={direction(p.change)}>{formatPct(p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </details>
    </figure>
  );
}
