// 히트맵 칸 배치 (squarified treemap). 값(시가총액)에 비례한 넓이로, 칸이 되도록 정사각형에 가깝게 나눈다.
// 큰 값부터 줄 하나에 넣어 보고, 넣었을 때 가장 길쭉한 칸이 더 길쭉해지면 그 줄을 닫고 남은 땅에서 새 줄을 시작한다.

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Entry<T> {
  item: T;
  area: number;
}

/** 줄에 든 칸 가운데 가장 길쭉한 칸의 가로세로 비 (1 이 정사각형) */
function worst(areas: number[], side: number): number {
  const sum = areas.reduce((a, b) => a + b, 0);
  const max = Math.max(...areas);
  const min = Math.min(...areas);
  return Math.max((side * side * max) / (sum * sum), (sum * sum) / (side * side * min));
}

/** 줄을 남은 땅의 짧은 변을 따라 깔고, 남은 땅을 돌려준다 */
function layRow<T>(row: Entry<T>[], rect: Rect, out: (Rect & { item: T })[]): Rect {
  const sum = row.reduce((a, e) => a + e.area, 0);
  if (rect.w >= rect.h) {
    const colW = sum / rect.h;
    let y = rect.y;
    for (const e of row) {
      const h = e.area / colW;
      out.push({ x: rect.x, y, w: colW, h, item: e.item });
      y += h;
    }
    return { x: rect.x + colW, y: rect.y, w: rect.w - colW, h: rect.h };
  }
  const rowH = sum / rect.w;
  let x = rect.x;
  for (const e of row) {
    const w = e.area / rowH;
    out.push({ x, y: rect.y, w, h: rowH, item: e.item });
    x += w;
  }
  return { x: rect.x, y: rect.y + rowH, w: rect.w, h: rect.h - rowH };
}

/** items 를 value 에 비례한 넓이로 rect 안에 나눠 놓는다. 0 이하 값은 빼고 큰 값부터 놓는다 */
export function squarify<T>(
  items: T[],
  value: (item: T) => number,
  rect: Rect,
): (Rect & { item: T })[] {
  const total = items.reduce((a, item) => a + Math.max(value(item), 0), 0);
  if (total <= 0 || rect.w <= 0 || rect.h <= 0) return [];
  const scale = (rect.w * rect.h) / total;
  const queue: Entry<T>[] = items
    .map((item) => ({ item, area: Math.max(value(item), 0) * scale }))
    .filter((e) => e.area > 0)
    .sort((a, b) => b.area - a.area);

  const out: (Rect & { item: T })[] = [];
  let free = { ...rect };
  let row: Entry<T>[] = [];
  while (queue.length) {
    const side = Math.min(free.w, free.h);
    const next = queue[0];
    const areas = row.map((e) => e.area);
    if (row.length === 0 || worst([...areas, next.area], side) <= worst(areas, side)) {
      row.push(next);
      queue.shift();
    } else {
      free = layRow(row, free, out);
      row = [];
    }
  }
  if (row.length) layRow(row, free, out);
  return out;
}
