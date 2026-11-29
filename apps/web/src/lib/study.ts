// 공부 탭에서 한 일(개념 읽음·면접 뼈대 봄·퀴즈 답·오답 다시 풀기)을 이 기기에 적어 둔다.
// 로그인이 없는 앱이라 기기마다 따로다. 저장이 막힌 브라우저(사생활 보호 모드 등)에서도 화면은 돌고 기록만 남지 않는다.
import { useCallback, useState } from "react";

import type { QuizItem, StudyDay } from "./api";

const KEY = "study:v1";

/** 브리핑 하루치에서 한 일 */
export interface DayProgress {
  concepts?: boolean;
  interview?: boolean;
  /** 문제 번호 → 고른 보기 번호 */
  answers?: Record<number, number>;
  /** 오답 노트에서 다시 맞힌 문제 번호 */
  fixed?: number[];
}

type Progress = Record<string, DayProgress>;

function load(): Progress {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Progress;
  } catch {
    return {};
  }
}

function save(progress: Progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // 저장할 수 없는 브라우저: 이번 화면에서만 기억한다
  }
}

/** 공부 기록 상태와 하루치를 고치는 함수. 고칠 때마다 기기에 저장한다 */
export function useStudyProgress() {
  const [progress, setProgress] = useState<Progress>(load);
  const update = useCallback((date: string, change: (day: DayProgress) => DayProgress) => {
    setProgress((all) => {
      const next = { ...all, [date]: change(all[date] ?? {}) };
      save(next);
      return next;
    });
  }, []);
  return [progress, update] as const;
}

/** 그날 할 일 세 가지(개념·면접·퀴즈)를 다 했는지 */
export function isDone(day: DayProgress | undefined, quizCount: number): boolean {
  if (!day?.concepts || !day.interview) return false;
  return Object.keys(day.answers ?? {}).length >= quizCount;
}

/**
 * 연속 공부 일수: 브리핑이 있는 날(주말·휴일은 건너뜀) 기준으로 최근부터 다 한 날을 센다.
 * 오늘 것을 아직 안 했으면 어제까지를 센다 (아침에 0일로 보이지 않게)
 */
export function streak(days: StudyDay[], progress: Progress): number {
  let count = 0;
  for (const [i, day] of days.entries()) {
    if (isDone(progress[day.date], day.quiz.length)) count += 1;
    else if (i > 0) break;
  }
  return count;
}

export interface WrongAnswer {
  date: string;
  index: number;
  item: QuizItem;
  chosen: number;
}

/** 오답 노트: 틀렸고 아직 다시 맞히지 않은 문제 (최근 날짜부터) */
export function wrongAnswers(days: StudyDay[], progress: Progress): WrongAnswer[] {
  return days.flatMap((day) =>
    Object.entries(progress[day.date]?.answers ?? {})
      .map(([index, chosen]) => ({ date: day.date, index: Number(index), chosen }))
      .filter(({ index, chosen }) => {
        const item = day.quiz[index];
        return item && chosen !== item.answer && !progress[day.date]?.fixed?.includes(index);
      })
      .map((wrong) => ({ ...wrong, item: day.quiz[wrong.index] })),
  );
}
