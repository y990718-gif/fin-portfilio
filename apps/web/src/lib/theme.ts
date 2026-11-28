// 화면 테마: system(기기 설정을 따름) · light · dark. 고른 값은 이 기기 브라우저에만 저장한다.
// 처음 그릴 때 깜빡이지 않도록 index.html 의 작은 스크립트가 저장된 값을 먼저 적용한다.
import { useSyncExternalStore } from "react";

export type Theme = "system" | "light" | "dark";

const KEY = "theme";
// 브라우저 위쪽 막대 색. styles.css 의 --bg 와 맞춘다
const BAR = { light: "#edf0ee", dark: "#0e1115" };

function stored(): Theme {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

let current: Theme = stored();
const listeners = new Set<() => void>();

function paintBar(theme: Theme) {
  // 시스템이면 index.html 의 media 별 기본값으로 돌리고, 고른 테마면 둘 다 그 색으로 맞춘다
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    const media = meta.getAttribute("media") ?? "";
    const dark = theme === "system" ? media.includes("dark") : theme === "dark";
    meta.setAttribute("content", dark ? BAR.dark : BAR.light);
  });
}

/** 테마를 바꾸고 저장한다. system 이면 data-theme 을 지워 기기 설정을 따른다 */
export function setTheme(theme: Theme) {
  current = theme;
  const root = document.documentElement;
  if (theme === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", theme);
  try {
    if (theme === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, theme);
  } catch {
    // 저장이 막힌 브라우저(사생활 보호 모드 등)에서는 이번 화면에만 적용한다
  }
  paintBar(theme);
  listeners.forEach((listener) => listener());
}

/** 지금 테마. setTheme 으로 바뀌면 이 값을 쓰는 화면이 모두 다시 그려진다 */
export function useTheme(): Theme {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}

export const THEME_LABEL: Record<Theme, string> = {
  system: "기기 설정",
  light: "밝게",
  dark: "어둡게",
};

/** 헤더 버튼을 누를 때마다 기기 설정 → 밝게 → 어둡게 순서로 바꾼다 */
export function nextTheme(theme: Theme): Theme {
  return theme === "system" ? "light" : theme === "light" ? "dark" : "system";
}

paintBar(current);
