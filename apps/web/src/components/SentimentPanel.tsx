// 시장 심리 패널(시장 탭): CNN 공포·탐욕 지수 반원 게이지와 세부 지표 7개, VIX 변동성 지수 값·추이.
// 숫자는 수집값 그대로다. 공포는 파랑·탐욕은 주황으로 칠해 시세 등락(빨강·파랑)과 헷갈리지 않게 한다.
// 화면에 들어오면 구간이 왼쪽부터 칠해지고 바늘이 0 에서 점수까지 돌며 숫자가 함께 올라간다.
import { useRef, type CSSProperties } from "react";

import { api, ApiError, useApi, type Quote, type Sentiment } from "../lib/api";
import { direction, formatChange, formatNumber, formatPct, shortDate } from "../lib/format";
import { useCountUp, useInView } from "../lib/motion";
import { Icon } from "./Icon";
import { Sparkline } from "./QuoteChart";
import { Bone } from "./Skeleton";
import { InlineError } from "./Status";

// CNN 구간 (0~100). 이름은 styles.css 의 --mood-* 색 토큰과 짝이다
const BANDS: { from: number; to: number; tone: string }[] = [
  { from: 0, to: 25, tone: "xfear" },
  { from: 25, to: 45, tone: "fear" },
  { from: 45, to: 55, tone: "neutral" },
  { from: 55, to: 75, tone: "greed" },
  { from: 75, to: 100, tone: "xgreed" },
];

const TONE: Record<string, string> = {
  "극단적 공포": "xfear",
  공포: "fear",
  중립: "neutral",
  탐욕: "greed",
  "극단적 탐욕": "xgreed",
};

function toneOf(score: number): string {
  return (BANDS.find((b) => score < b.to) ?? BANDS[BANDS.length - 1]).tone;
}

// 게이지 중심과 반지름 (viewBox 220×128 안)
const CX = 110;
const CY = 112;
const R = 88;

/** 0~100 값을 반원 위 좌표로. 왼쪽 끝이 0, 오른쪽 끝이 100 */
function at(value: number, radius: number): [number, number] {
  const t = Math.PI * (1 - value / 100);
  return [CX + radius * Math.cos(t), CY - radius * Math.sin(t)];
}

function arc(from: number, to: number): string {
  // 구간 사이를 조금 띄워 칸이 나뉘어 보이게 한다
  const [x1, y1] = at(from + 0.8, R);
  const [x2, y2] = at(to - 0.8, R);
  return `M${x1.toFixed(1)},${y1.toFixed(1)} A${R},${R} 0 0 1 ${x2.toFixed(1)},${y2.toFixed(1)}`;
}

/** 반원 게이지: 다섯 구간 중 지금 구간만 진하게, 바늘이 점수를 가리킨다 */
function Gauge({ score, rating }: { score: number; rating: string | null }) {
  const now = toneOf(score);
  // 바늘은 0(왼쪽)을 가리키게 그려 두고 돌린다. 0~100 이 반 바퀴(180도)
  const turn = { "--turn": `${(score * 1.8).toFixed(1)}deg` } as CSSProperties;
  return (
    <svg
      className="gauge"
      viewBox="0 0 220 128"
      role="img"
      aria-label={`공포·탐욕 지수 ${Math.round(score)}, ${rating ?? ""}`}
    >
      {BANDS.map((b, i) => (
        <path
          key={b.tone}
          d={arc(b.from, b.to)}
          pathLength={1}
          className={`gauge-band m-draw mood-${b.tone}${b.tone === now ? " is-now" : ""}`}
          style={{ "--i": i } as CSSProperties}
        />
      ))}
      <g className="gauge-turn" style={turn}>
        <line x1={CX} y1={CY} x2={CX - 70} y2={CY} className="gauge-needle" />
      </g>
      <circle cx={CX} cy={CY} r={6} className="gauge-hub" />
      <text x={12} y={126} className="axis">
        0
      </text>
      <text x={208} y={126} className="axis" textAnchor="end">
        100
      </text>
    </svg>
  );
}

/** 최근 공포·탐욕 추이 (0~100). 가운데 50 줄 위는 탐욕, 아래는 공포 */
function FgHistory({ points }: { points: Sentiment["history"] }) {
  // 게이지보다 아래에 있어 따로 화면에 들어올 때 그린다
  const ref = useRef<HTMLElement>(null);
  const shown = useInView(ref);
  const n = points.length;
  const x = (i: number) => (i / (n - 1)) * 100;
  const y = (v: number) => 40 - (v / 100) * 40;
  const line = points
    .map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(2)},${y(p.score).toFixed(2)}`)
    .join(" ");
  const last = points[n - 1];
  return (
    <figure ref={ref} className={`fg-history reveal${shown ? " is-in" : ""}`}>
      <figcaption>
        <span>최근 {n}일</span>
        <span className="num">
          최저 {Math.round(Math.min(...points.map((p) => p.score)))} · 최고{" "}
          {Math.round(Math.max(...points.map((p) => p.score)))}
        </span>
      </figcaption>
      {/* 바탕(구간)과 선을 두 장으로 겹친다. 선만 왼쪽부터 걷어 내듯 드러내려고 나눴다
          (늘여 그리는 선은 non-scaling-stroke 라 선 그리기(m-draw)가 어긋난다) */}
      <div className="fg-plot">
        <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
          <rect x="0" y="0" width="100" height="20" className="fg-zone-greed" />
          <rect x="0" y="20" width="100" height="20" className="fg-zone-fear" />
          <line x1="0" x2="100" y1="20" y2="20" className="fg-mid" />
        </svg>
        <svg
          viewBox="0 0 100 40"
          preserveAspectRatio="none"
          className="m-wipe"
          role="img"
          aria-label={`최근 ${n}일 공포·탐욕 지수 추이, 마지막 ${Math.round(last.score)}`}
        >
          <path d={line} className="fg-line" />
        </svg>
      </div>
    </figure>
  );
}

function FearGreed({ data }: { data: Sentiment }) {
  const ref = useRef<HTMLDivElement>(null);
  const shown = useInView(ref);
  const score = Math.round(data.score);
  const counted = Math.round(useCountUp(data.score, shown));
  const tone = (data.rating && TONE[data.rating]) || toneOf(data.score);
  const past: [string, number | null][] = [
    ["전일", data.previous_close],
    ["1주 전", data.week_ago],
    ["1달 전", data.month_ago],
    ["1년 전", data.year_ago],
  ];
  return (
    <div ref={ref} className={`fg reveal${shown ? " is-in" : ""}`}>
      <h3>
        공포·탐욕 지수 <span className="muted-text">CNN</span>
      </h3>
      <Gauge score={data.score} rating={data.rating} />
      <p className="fg-score">
        {/* 세는 동안 자릿수가 바뀌어도 옆 이름표가 움직이지 않게 끝 자릿수만큼 자리를 잡는다.
            읽어 주는 값은 게이지의 설명(aria-label)에 있다 */}
        <b aria-hidden="true" style={{ minWidth: `${String(score).length}ch` }}>
          {counted}
        </b>
        {data.rating && <span className={`mood-chip m-fade mood-${tone}`}>{data.rating}</span>}
      </p>
      <dl className="fg-past">
        {past.map(([label, value], i) => (
          <div key={label} className="m-fade" style={{ "--i": i } as CSSProperties}>
            <dt>{label}</dt>
            <dd>{value === null ? "–" : Math.round(value)}</dd>
          </div>
        ))}
      </dl>
      {data.history.length > 1 && <FgHistory points={data.history} />}
    </div>
  );
}

// VIX 참고 구간. 시장에서 흔히 쓰는 어림값이다 (공식 기준 아님)
function vixZone(value: number): { label: string; range: string } {
  if (value < 15) return { label: "안정", range: "15 미만" };
  if (value < 20) return { label: "보통", range: "15–20" };
  if (value < 30) return { label: "불안", range: "20–30" };
  return { label: "공포", range: "30 이상" };
}

function Vix({ quote }: { quote: Quote }) {
  const zone = vixZone(quote.price);
  return (
    <div className="vix">
      <h3>
        VIX 변동성 지수
        <span className="vix-zone">
          {zone.label} 구간 {zone.range}
        </span>
      </h3>
      <p className="vix-value">
        <b>{formatNumber(quote.price, quote.digits)}</b>
        <span className={direction(quote.change)}>
          {formatChange(quote)} {formatPct(quote)}
        </span>
      </p>
      <Sparkline quote={quote} />
    </div>
  );
}

/** 시장 탭의 시장 심리 패널. 공포·탐욕 지수와 VIX 를 따로 불러 한쪽이 실패해도 다른 쪽은 보여 준다 */
export function SentimentPanel() {
  const fg = useApi(api.sentiment, "sentiment");
  const vix = useApi(() => api.quoteHistory("^VIX"), "vix-history");
  const vixQuote = vix.status === "ready" ? vix.data.at(-1) : undefined;

  return (
    <section className="panel sentiment" aria-labelledby="sentiment-title">
      <h2 className="kicker" id="sentiment-title">
        <Icon name="gauge" />
        시장 심리
        {fg.status === "ready" && (
          <span className="kicker-note">미국 증시 기준 · {shortDate(fg.data.date)}</span>
        )}
      </h2>
      <div className="mood-grid">
        {fg.status === "loading" && <Bone h={200} onPanel />}
        {fg.status === "error" &&
          (fg.error instanceof ApiError && fg.error.status === 404 ? (
            <p className="empty-note">
              시장 심리 데이터가 아직 없어요. 내일 아침 브리핑 때 채워져요.
            </p>
          ) : (
            <InlineError text="공포·탐욕 지수를 불러오지 못했어요." onRetry={fg.reload} />
          ))}
        {fg.status === "ready" && <FearGreed data={fg.data} />}

        <div className="mood-side">
          {vix.status === "loading" && <Bone h={96} onPanel />}
          {vix.status === "error" && (
            <InlineError text="VIX 를 불러오지 못했어요." onRetry={vix.reload} />
          )}
          {vixQuote && <Vix quote={vixQuote} />}
          {fg.status === "ready" && fg.data.components.length > 0 && (
            <ul className="mood-parts" aria-label="공포·탐욕 지수 세부 지표">
              {fg.data.components.map((part) => (
                <li key={part.key}>
                  <span className="part-name">
                    {part.name}
                    <small>{part.about}</small>
                  </span>
                  {part.rating && (
                    <span className={`mood-chip mood-${TONE[part.rating] ?? "neutral"}`}>
                      {part.rating}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <p className="caption">
        공포는 파랑, 탐욕은 주황 · {fg.status === "ready" ? fg.data.source : "CNN Business"} 제공 ·
        VIX 는 Yahoo Finance
      </p>
    </section>
  );
}
