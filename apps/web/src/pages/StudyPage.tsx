// 공부 탭: 오늘 브리핑 뉴스로 은행 필기·면접을 준비한다 (Claude Design '취준생 공부 탭' 시안).
// 왼쪽(읽기) 필기 개념 → 면접 연습, 오른쪽(하기) 오늘 할 것 → 확인 퀴즈 → 테마 노트·오답 노트. 모바일은 한 줄로 쌓는다.
// 글은 GPT 가 그날 뉴스로 쓰고, 근거 기사 링크는 코드가 붙인다. 한 일(읽음·답)은 이 기기에만 저장한다(lib/study).
import { useState, type ReactNode } from "react";

import { Icon } from "../components/Icon";
import { Rich } from "../components/Rich";
import { Bone, ListSkeleton } from "../components/Skeleton";
import { ErrorMessage, InlineError } from "../components/Status";
import {
  api,
  STUDY_TOPICS,
  useApi,
  type BriefingContent,
  type Concept,
  type QuizItem,
  type StudyDay,
  type StudyTopic,
} from "../lib/api";
import { dateParts, shortDate } from "../lib/format";
import {
  streak,
  useStudyProgress,
  wrongAnswers,
  type DayProgress,
  type WrongAnswer,
} from "../lib/study";

const CIRCLED = ["①", "②", "③", "④", "⑤"];

/** 보기 이름: O/X 는 그대로, 객관식은 ①②③④ 를 붙인다 */
function choiceLabel(item: QuizItem, i: number): string {
  return item.choices.length === 2 ? item.choices[i] : `${CIRCLED[i]} ${item.choices[i]}`;
}

/** 오늘 할 것 세 가지와 연속 공부 일수 */
function TodaySteps({
  day,
  quizCount,
  days,
}: {
  day: DayProgress;
  quizCount: number;
  days: number;
}) {
  const answered = Object.keys(day.answers ?? {}).length;
  const steps = [
    { label: "개념 읽기", done: Boolean(day.concepts) },
    { label: "면접 연습", done: Boolean(day.interview) },
    { label: `퀴즈 ${answered}/${quizCount}`, done: answered >= quizCount },
  ];
  return (
    <section className="panel study-steps" aria-labelledby="study-steps-title">
      <h2 id="study-steps-title">
        오늘 할 것
        <span className="study-streak">{days > 0 ? `연속 ${days}일째` : "오늘부터 시작"}</span>
      </h2>
      <ol>
        {steps.map((step) => (
          <li key={step.label} className={step.done ? "is-done" : undefined}>
            {step.done && <Icon name="check" />}
            {step.label}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** 필기 개념: 테마 꼬리표 · 개념 이름 · 원리 설명 · 근거 기사. 다 읽으면 버튼으로 표시한다 */
function Concepts({
  concepts,
  read,
  onRead,
}: {
  concepts: Concept[];
  read: boolean;
  onRead: () => void;
}) {
  return (
    <section className="study-concepts" aria-labelledby="concepts-title">
      <h2 className="kicker" id="concepts-title">
        <Icon name="term" />
        필기 개념
        <span className="kicker-note">오늘 뉴스로 {concepts.length}개</span>
      </h2>
      {concepts.map((concept) => (
        <article key={concept.title} className="concept">
          <span className="topic-tag">{concept.topic}</span>
          <h3>{concept.title}</h3>
          <p>
            <Rich text={concept.explanation} />
          </p>
          {concept.link && (
            <a
              className="concept-news"
              href={concept.link}
              target="_blank"
              rel="noopener noreferrer"
            >
              오늘 뉴스 · {concept.news_title}
              <Icon name="external" />
            </a>
          )}
        </article>
      ))}
      <button
        type="button"
        className={read ? "study-done is-done" : "study-done"}
        onClick={onRead}
        disabled={read}
      >
        <Icon name="check" />
        {read ? "다 읽었어요" : `개념 ${concepts.length}개 다 읽었어요`}
      </button>
    </section>
  );
}

/** 면접 연습: 질문을 크게, 답변 뼈대는 접어 두고 먼저 말해 보게 한다. 뼈대를 열면 오늘 할 것에 표시 */
function InterviewPractice({
  interview,
  onOpen,
}: {
  interview: BriefingContent["interview"];
  onOpen: () => void;
}) {
  return (
    <section className="study-interview" aria-labelledby="interview-title">
      <h2 className="kicker" id="interview-title">
        <Icon name="interview" />
        면접 연습
      </h2>
      <p className="interview-q">“{interview.question}”</p>
      <p className="interview-hint">먼저 1분 동안 소리 내어 답해 보고, 뼈대와 비교해 보세요</p>
      <div className="interview-body">
        <details
          className="interview-answer"
          onToggle={(e) => {
            if (e.currentTarget.open) onOpen();
          }}
        >
          <summary>답변 뼈대 보기</summary>
          <ol>
            {interview.answer_points.map((point) => (
              <li key={point}>
                <Rich text={point} />
              </li>
            ))}
          </ol>
        </details>
        {interview.follow_up && (
          <p className="follow-up">
            <b>꼬리 질문</b>
            {interview.follow_up}
          </p>
        )}
      </div>
    </section>
  );
}

/** 문제 하나: 고르면 정답·내 답을 색으로 보이고 해설을 편다. 퀴즈와 오답 노트가 함께 쓴다 */
function QuizQuestion({
  item,
  label,
  chosen,
  onChoose,
}: {
  item: QuizItem;
  label: string;
  chosen: number | undefined;
  onChoose: (choice: number) => void;
}) {
  const answered = chosen !== undefined;
  return (
    <div className="quiz-question">
      <p className="quiz-q">
        {label}. {item.question}
      </p>
      <div className={item.choices.length === 2 ? "quiz-choices is-ox" : "quiz-choices"}>
        {item.choices.map((_, i) => {
          const state = !answered
            ? ""
            : i === item.answer
              ? " is-answer"
              : i === chosen
                ? " is-wrong"
                : "";
          return (
            <button
              key={i}
              type="button"
              className={`quiz-choice${state}`}
              onClick={() => onChoose(i)}
              disabled={answered}
              aria-pressed={chosen === i}
            >
              {choiceLabel(item, i)}
              {answered && i === item.answer && <small>정답</small>}
              {answered && i === chosen && i !== item.answer && <small>내 답</small>}
            </button>
          );
        })}
      </div>
      {answered && (
        <p className="quiz-expl" aria-live="polite">
          <b>{chosen === item.answer ? "맞았어요" : "아쉬워요"}</b> <Rich text={item.explanation} />
        </p>
      )}
    </div>
  );
}

/** 확인 퀴즈: 한 문제씩, 다 풀면 점수와 문제별 결과. 답은 기기에 저장되어 다시 열어도 그대로다 */
function Quiz({
  items,
  answers,
  onAnswer,
}: {
  items: QuizItem[];
  answers: Record<number, number>;
  onAnswer: (index: number, choice: number) => void;
}) {
  const firstOpen = items.findIndex((_, i) => answers[i] === undefined);
  const [shown, setShown] = useState<number | null>(null);
  // 고른 문제가 없으면 아직 안 푼 첫 문제, 다 풀었으면 결과
  const current = shown ?? (firstOpen === -1 ? null : firstOpen);
  const correct = items.filter((item, i) => answers[i] === item.answer).length;

  return (
    <section className="panel quiz" aria-labelledby="quiz-title">
      <h2 id="quiz-title">
        확인 퀴즈
        <span className="num">
          {current === null
            ? `${correct} / ${items.length} 맞음`
            : `${current + 1} / ${items.length}`}
        </span>
      </h2>
      {current === null ? (
        <div className="quiz-result">
          <p>
            {items.length}문제 중 <b>{correct}개</b> 맞았어요.
            {correct < items.length && " 틀린 문제는 오답 노트에 모아 둘게요."}
          </p>
          <ol>
            {items.map((item, i) => (
              <li key={item.question}>
                <button type="button" className="link-button" onClick={() => setShown(i)}>
                  Q{i + 1} {answers[i] === item.answer ? "정답" : "오답"} · 해설 보기
                </button>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <>
          <QuizQuestion
            item={items[current]}
            label={`Q${current + 1}`}
            chosen={answers[current]}
            onChoose={(choice) => {
              // 답한 문제에 머물러 해설을 보여 준다 (자동으로 다음 문제로 넘어가지 않게)
              setShown(current);
              onAnswer(current, choice);
            }}
          />
          {answers[current] !== undefined && (
            <p className="quiz-next">
              <button
                type="button"
                className="primary-button"
                onClick={() => {
                  // 뒤쪽의 안 푼 문제 → 앞쪽의 안 푼 문제 → 다 풀었으면 결과(null)
                  const open = items.map((_, i) => i).filter((i) => answers[i] === undefined);
                  setShown(open.find((i) => i > current) ?? open[0] ?? null);
                }}
              >
                {items.some((_, i) => i !== current && answers[i] === undefined)
                  ? "다음 문제"
                  : "결과 보기"}
              </button>
            </p>
          )}
        </>
      )}
    </section>
  );
}

/** 테마 노트: 지난 브리핑의 필기 개념을 테마별로 모은다. 테마를 누르면 그 개념 목록이 펼쳐진다 */
function ThemeNotes({ days, children }: { days: StudyDay[]; children?: ReactNode }) {
  const [picked, setPicked] = useState<StudyTopic | null>(null);
  const byTopic = new Map<StudyTopic, { date: string; concept: Concept }[]>();
  for (const day of days) {
    for (const concept of day.concepts) {
      byTopic.set(concept.topic, [
        ...(byTopic.get(concept.topic) ?? []),
        { date: day.date, concept },
      ]);
    }
  }
  const list = picked ? (byTopic.get(picked) ?? []) : [];
  return (
    <section className="panel theme-notes" aria-labelledby="theme-notes-title">
      <h2 id="theme-notes-title">
        테마 노트
        <span className="muted-text">지난 브리핑 {days.length}일치</span>
      </h2>
      <div className="theme-grid">
        {STUDY_TOPICS.map((topic) => {
          const count = byTopic.get(topic)?.length ?? 0;
          return (
            <button
              key={topic}
              type="button"
              className={picked === topic ? "theme-chip is-picked" : "theme-chip"}
              onClick={() => setPicked(picked === topic ? null : topic)}
              disabled={count === 0}
              aria-pressed={picked === topic}
            >
              {topic}
              <b className="num">{count}</b>
            </button>
          );
        })}
      </div>
      {picked && (
        <ul className="theme-list" aria-label={`${picked} 개념`}>
          {list.map(({ date, concept }) => {
            const { month, day } = dateParts(date);
            return (
              <li key={`${date}-${concept.title}`}>
                <details>
                  <summary>
                    <span className="num">
                      {month}/{day}
                    </span>
                    {concept.title}
                  </summary>
                  <p>
                    <Rich text={concept.explanation} />
                  </p>
                </details>
              </li>
            );
          })}
        </ul>
      )}
      {children}
    </section>
  );
}

/** 오답 노트: 틀린 문제를 다시 풀고, 맞히면 목록에서 뺀다 */
function WrongNote({
  wrongs,
  onFixed,
}: {
  wrongs: WrongAnswer[];
  onFixed: (wrong: WrongAnswer) => void;
}) {
  const [open, setOpen] = useState(false);
  const [retry, setRetry] = useState<Record<string, number>>({});
  if (wrongs.length === 0) return null;
  return (
    <section className="wrong-note" aria-labelledby="wrong-note-title">
      <button
        type="button"
        className="wrong-toggle"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        id="wrong-note-title"
      >
        오답 노트 {wrongs.length}문제
        <span>{open ? "접기" : "다시 풀기"}</span>
      </button>
      {open && (
        <ul>
          {wrongs.map((wrong) => {
            const key = `${wrong.date}-${wrong.index}`;
            return (
              <li key={key}>
                <small>{shortDate(wrong.date)} 퀴즈</small>
                <QuizQuestion
                  item={wrong.item}
                  label={`Q${wrong.index + 1}`}
                  chosen={retry[key]}
                  onChoose={(choice) => {
                    setRetry({ ...retry, [key]: choice });
                    if (choice === wrong.item.answer) onFixed(wrong);
                  }}
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** 불러오는 동안: 오른쪽 단 패널과 개념 목록 자리를 잡아 둔다 */
function StudySkeleton() {
  return (
    <div className="study-grid" aria-hidden="true">
      <section className="panel study-steps">
        <Bone h={62} onPanel />
      </section>
      <div className="study-main">
        <ListSkeleton rows={3} label="공부 항목을 불러오는 중" />
      </div>
      <aside className="study-aside">
        <section className="panel">
          <Bone h={180} onPanel />
        </section>
      </aside>
    </div>
  );
}

/** 공부 탭: 오늘 브리핑의 공부 항목 + 지난 브리핑에서 모은 테마 노트·오답 노트 */
export function StudyPage() {
  const latest = useApi(api.latestBriefing, "latest");
  const notes = useApi(() => api.study(60), "study");
  const [progress, update] = useStudyProgress();
  const days = notes.status === "ready" ? notes.data : [];

  const briefing = latest.status === "ready" ? latest.data : null;
  const content = briefing?.content ?? null;
  const today = briefing && content?.concepts?.length ? briefing.date : null;
  const quiz = content?.quiz ?? [];
  const mine = (today && progress[today]) || {};

  return (
    <>
      <header className="page-title">
        <h1>공부</h1>
        <p>
          {briefing ? `${shortDate(briefing.date)} 브리핑 뉴스로` : "오늘 브리핑 뉴스로"} 은행
          필기·면접 준비 · AI 가 정리한 글이라 교재로 한 번 더 확인하세요
        </p>
      </header>
      {latest.status === "loading" && <StudySkeleton />}
      {latest.status === "error" && (
        <ErrorMessage
          error={latest.error}
          onRetry={latest.reload}
          emptyText="아직 만들어진 브리핑이 없어요. 평일 아침 7시 30분에 만나요."
        />
      )}
      {latest.status === "ready" && (
        <div className="study-grid">
          {today && (
            <TodaySteps
              day={mine}
              quizCount={quiz.length}
              days={streak(
                days.some((d) => d.date === today)
                  ? days
                  : [{ date: today, concepts: content?.concepts ?? [], quiz }, ...days],
                progress,
              )}
            />
          )}
          <div className="study-main">
            {today && content ? (
              <>
                <Concepts
                  concepts={content.concepts ?? []}
                  read={Boolean(mine.concepts)}
                  onRead={() => update(today, (d) => ({ ...d, concepts: true }))}
                />
                <InterviewPractice
                  interview={content.interview}
                  onOpen={() => update(today, (d) => ({ ...d, interview: true }))}
                />
              </>
            ) : (
              <p className="empty-note study-empty">
                이 브리핑에는 공부 항목이 아직 없어요. 다음 평일 아침 7시 30분 브리핑부터 필기
                개념·면접 질문·퀴즈가 함께 와요.
              </p>
            )}
          </div>
          <aside className="study-aside">
            {today && quiz.length > 0 && (
              <Quiz
                items={quiz}
                answers={mine.answers ?? {}}
                onAnswer={(index, choice) =>
                  update(today, (d) => ({ ...d, answers: { ...d.answers, [index]: choice } }))
                }
              />
            )}
            {notes.status === "loading" && (
              <section className="panel">
                <Bone h={160} onPanel />
              </section>
            )}
            {notes.status === "error" && (
              <section className="panel">
                <InlineError text="테마 노트를 불러오지 못했어요." onRetry={notes.reload} />
              </section>
            )}
            {notes.status === "ready" && (
              <ThemeNotes days={days}>
                <WrongNote
                  wrongs={wrongAnswers(days, progress)}
                  onFixed={(wrong) =>
                    update(wrong.date, (d) => ({ ...d, fixed: [...(d.fixed ?? []), wrong.index] }))
                  }
                />
              </ThemeNotes>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
