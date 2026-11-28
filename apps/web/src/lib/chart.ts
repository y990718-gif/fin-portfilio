// 그래프 공용 계산. SVG 를 실제 픽셀 폭으로 그려서 선 두께·점이 찌그러지지 않게 한다.
import { useLayoutEffect, useRef, useState } from "react";

/** 요소의 실제 폭(px). 화면 폭이 바뀌면 다시 잰다 */
export function useWidth<T extends Element>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** 눈금 간격을 1·2·2.5·5 × 10ⁿ 중 하나로 맞춘다 */
function niceStep(raw: number): number {
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pow;
}

/** [min, max] 를 덮는 깔끔한 눈금 3~5개와 소수 자릿수 */
export function niceTicks(min: number, max: number, count = 4) {
  if (min === max) {
    const pad = Math.abs(min) * 0.01 || 1;
    min -= pad;
    max += pad;
  }
  const step = niceStep((max - min) / count);
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let t = lo; t <= hi + step / 2; t += step) ticks.push(Number(t.toFixed(10)));
  const decimals = (String(Number(step.toFixed(10))).split(".")[1] ?? "").length;
  return { ticks, lo, hi, decimals };
}

/** 0 을 가운데 둔 막대의 끝 값(±). max 이상인 첫 깔끔한 값 */
export function niceLimit(max: number): number {
  return (
    [0.5, 1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30, 50, 100].find((s) => s >= max) ?? Math.ceil(max)
  );
}

/** 기준선(base)에서 끝(end)까지 막대. 끝만 둥글리고 기준선 쪽은 각지게 둔다 */
export function barPath(x: number, width: number, base: number, end: number, radius = 3): string {
  const h = Math.abs(end - base);
  if (h < 0.5) return "";
  const r = Math.min(radius, width / 2, h);
  const d = end < base ? 1 : -1; // 위로 자라면 1
  const tip = end + d * r;
  return [
    `M${x},${base}`,
    `V${tip}`,
    `Q${x},${end} ${x + r},${end}`,
    `H${x + width - r}`,
    `Q${x + width},${end} ${x + width},${tip}`,
    `V${base}`,
    "Z",
  ].join(" ");
}
