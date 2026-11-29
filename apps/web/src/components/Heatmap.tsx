// 나스닥 100 히트맵: 업종 → 종목 순으로 칸을 나누고(넓이 = 시가총액) 등락률로 칠한다.
// 히트맵만 미국식 색(상승 초록·하락 빨강)이고, 고른 종목·오른/내린 종목·숫자표를 함께 둔다.
import { useMemo, useState, type PointerEvent } from "react";

import { api, ApiError, useApi, type MarketMapItem } from "../lib/api";
import { useWidth } from "../lib/chart";
import { dateParts, direction, formatPctArrow } from "../lib/format";
import { squarify, type Rect } from "../lib/treemap";
import { Icon } from "./Icon";
import { PlotSkeleton } from "./Skeleton";
import { InlineError } from "./Status";

// 등락률 구간. 히트맵만 미국식으로 상승 초록(u), 하락 빨강(d), 거의 그대로면 회색 (사용자 요청).
// 나머지 화면은 한국식(상승 빨강·하락 파랑) 그대로다. 색은 styles.css 의 --hm-* 토큰
const STEPS = [0.5, 2, 4];
const LEGEND = ["−4%", "−2%", "−0.5", "0", "+0.5", "+2%", "+4%"];
const LEGEND_CLASS = ["hm-d3", "hm-d2", "hm-d1", "hm-0", "hm-u1", "hm-u2", "hm-u3"];
const SECTOR_HEAD = 16;

function tone(pct: number): string {
  const level = STEPS.filter((step) => Math.abs(pct) >= step).length;
  return level === 0 ? "hm-0" : `hm-${pct > 0 ? "u" : "d"}${level}`;
}

/** 5.21조 달러 · 2,556억 달러 */
function formatCap(cap: number): string {
  if (cap >= 1e12) return `${(cap / 1e12).toFixed(2)}조 달러`;
  return `${Math.round(cap / 1e8).toLocaleString("ko-KR")}억 달러`;
}

function formatPct(pct: number): string {
  return `${pct > 0 ? "+" : ""}${pct.toFixed(2)}%`;
}

interface Tile extends Rect {
  item: MarketMapItem;
}

interface SectorBox extends Rect {
  name: string;
  showName: boolean;
}

/** 업종 넓이를 먼저 나누고, 업종 안에서 종목 칸을 나눈다 (칸 넓이 = 시가총액) */
function layout(items: MarketMapItem[], width: number, height: number) {
  const sectors = new Map<string, MarketMapItem[]>();
  for (const item of items) sectors.set(item.sector, [...(sectors.get(item.sector) ?? []), item]);
  const groups = [...sectors].map(([name, list]) => ({
    name,
    list,
    cap: list.reduce((a, i) => a + i.market_cap, 0),
  }));
  const boxes: SectorBox[] = [];
  const tiles: Tile[] = [];
  for (const box of squarify(groups, (g) => g.cap, { x: 0, y: 0, w: width, h: height })) {
    const showName = box.w > 64 && box.h > 56;
    boxes.push({ ...box, name: box.item.name, showName });
    const inner = showName
      ? { x: box.x, y: box.y + SECTOR_HEAD, w: box.w, h: box.h - SECTOR_HEAD }
      : box;
    tiles.push(...squarify(box.item.list, (i) => i.market_cap, inner));
  }
  return { boxes, tiles };
}

function TileLabel({ tile }: { tile: Tile }) {
  const { w, h, item } = tile;
  const size = Math.max(9, Math.min(20, Math.min(w / 4.2, h / 2.8)));
  // 글자가 칸 밖으로 나가지 않을 때만 쓴다
  if (item.symbol.length * size * 0.62 > w - 6 || h < size + 6) return null;
  const showPct = h >= size * 2.3 + 6 && w >= 40;
  const cx = tile.x + w / 2;
  const cy = tile.y + h / 2;
  return (
    <text x={cx} y={showPct ? cy - size * 0.15 : cy} textAnchor="middle" dominantBaseline="middle">
      <tspan className="hm-sym" fontSize={size}>
        {item.symbol}
      </tspan>
      {showPct && (
        <tspan className="hm-pct" x={cx} dy={size * 1.15} fontSize={size * 0.72}>
          {formatPct(item.change_pct)}
        </tspan>
      )}
    </text>
  );
}

function Movers({ title, items }: { title: string; items: MarketMapItem[] }) {
  return (
    <div className="movers">
      <h3>{title}</h3>
      <ol>
        {items.map((item) => (
          <li key={item.symbol}>
            <b>{item.symbol}</b>
            <span className="mover-name">{item.name}</span>
            <span className={direction(item.change_pct)}>{formatPctArrow(item.change_pct)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** 나스닥 100 히트맵 패널. 칸을 누르면 그 종목 정보를 아래(넓은 PC 는 옆 단)에 보여 주고, 표로도 볼 수 있다 */
export function Heatmap() {
  const state = useApi(api.heatmap, "heatmap");
  const [ref, width] = useWidth<HTMLDivElement>();
  const [picked, setPicked] = useState<string | null>(null);
  const data = state.status === "ready" ? state.data : null;
  // 768px 부터(태블릿·PC)는 가로로 긴 판, 휴대폰은 세로로 긴 판으로 그려 칸이 너무 납작해지지 않게 한다
  const height =
    width >= 768
      ? Math.round(Math.min(640, Math.max(420, width * 0.56)))
      : Math.round(Math.max(440, width * 1.25));

  const { boxes, tiles } = useMemo(
    () => (data && width > 0 ? layout(data.items, width, height) : { boxes: [], tiles: [] }),
    [data, width, height],
  );
  const sorted = useMemo(
    () => [...(data?.items ?? [])].sort((a, b) => b.change_pct - a.change_pct),
    [data],
  );
  const current = data?.items.find((i) => i.symbol === picked) ?? null;

  function pick(event: PointerEvent<SVGSVGElement>) {
    const symbol = (event.target as Element).closest("[data-symbol]")?.getAttribute("data-symbol");
    if (symbol) setPicked(symbol);
  }

  const traded = data ? dateParts(data.trade_date) : null;

  return (
    <section className="panel heatmap" aria-labelledby="heatmap-title">
      <h2 className="kicker" id="heatmap-title">
        <Icon name="heatmap" />
        나스닥 100 히트맵
        {traded && (
          <span className="kicker-note">
            {traded.month}월 {traded.day}일 (현지) 장 마감
          </span>
        )}
      </h2>

      {/* 넓은 PC 에서는 오른쪽에 고른 종목·범례·오른/내린 종목 단을 둔다 */}
      <div className="hm-body">
        <div ref={ref} className="hm-plot" style={{ height }}>
          {state.status === "loading" && <PlotSkeleton />}
          {state.status === "error" &&
            (state.error instanceof ApiError && state.error.status === 404 ? (
              <p className="chart-empty">
                히트맵 데이터가 아직 없어요. 내일 아침 브리핑 때 채워져요.
              </p>
            ) : (
              <div className="chart-empty">
                <InlineError text="히트맵을 불러오지 못했어요." onRetry={state.reload} />
              </div>
            ))}
          {width > 0 && tiles.length > 0 && (
            <svg
              width={width}
              height={height}
              role="img"
              aria-label={`나스닥 100 종목 ${tiles.length}개. 칸 크기는 시가총액, 색은 등락률`}
              onPointerDown={pick}
              onPointerMove={(e) => e.pointerType === "mouse" && pick(e)}
            >
              {boxes.map((box) => (
                <g key={box.name}>
                  <rect className="hm-sector" x={box.x} y={box.y} width={box.w} height={box.h} />
                  {box.showName && (
                    <text className="hm-sector-name" x={box.x + 6} y={box.y + 12}>
                      {box.name}
                    </text>
                  )}
                </g>
              ))}
              {tiles.map((tile) => (
                <g
                  key={tile.item.symbol}
                  data-symbol={tile.item.symbol}
                  className={`hm-tile ${tone(tile.item.change_pct)}`}
                >
                  {/* 1.5px 틈으로 칸을 나눈다 (테두리 선 대신 바탕색) */}
                  <rect
                    x={tile.x + 0.75}
                    y={tile.y + 0.75}
                    width={Math.max(tile.w - 1.5, 0)}
                    height={Math.max(tile.h - 1.5, 0)}
                    className={tile.item.symbol === picked ? "is-picked" : undefined}
                  />
                  <TileLabel tile={tile} />
                </g>
              ))}
            </svg>
          )}
        </div>

        <div className="hm-side">
          <p className="hm-readout" aria-live="polite">
            {current ? (
              <>
                <b>{current.symbol}</b>
                <span>{current.name}</span>
                <span className="muted-text">{current.sector}</span>
                {current.price !== null && (
                  <span className="num">${current.price.toLocaleString("en-US")}</span>
                )}
                <b className={`num ${direction(current.change_pct)}`}>
                  {formatPctArrow(current.change_pct)}
                </b>
                <span className="muted-text">시가총액 {formatCap(current.market_cap)}</span>
              </>
            ) : (
              <span className="muted-text">
                칸을 누르면 종목 정보가 보여요 · 칸 크기는 시가총액
              </span>
            )}
          </p>

          <div className="hm-legend" aria-label="색 범례: 하락은 빨강, 상승은 초록">
            {LEGEND.map((label, i) => (
              <span key={label} className={`hm-key ${LEGEND_CLASS[i]}`}>
                {label}
              </span>
            ))}
          </div>

          {sorted.length > 0 && (
            <div className="movers-grid">
              <Movers title="많이 오른 종목" items={sorted.slice(0, 5)} />
              <Movers title="많이 내린 종목" items={[...sorted].reverse().slice(0, 5)} />
            </div>
          )}
        </div>
      </div>

      {data && (
        <details className="chart-table">
          <summary>{data.items.length}종목 숫자로 보기</summary>
          <table>
            <thead>
              <tr>
                <th scope="col">종목</th>
                <th scope="col">업종</th>
                <th scope="col">시가총액</th>
                <th scope="col">등락률</th>
              </tr>
            </thead>
            <tbody>
              {[...data.items]
                .sort((a, b) => b.market_cap - a.market_cap)
                .map((item) => (
                  <tr key={item.symbol}>
                    <th scope="row">
                      {item.symbol} <span className="muted-text">{item.name}</span>
                    </th>
                    <td className="text">{item.sector}</td>
                    <td>{formatCap(item.market_cap)}</td>
                    <td className={direction(item.change_pct)}>{formatPct(item.change_pct)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </details>
      )}
      <p className="caption">
        Nasdaq 제공 · 장 마감 기준 값 그대로 · 히트맵만 미국식 색 (상승 초록, 하락 빨강)
      </p>
    </section>
  );
}
