// 불러오는 동안 보여 주는 뼈대 화면(스켈레톤). 실제 화면과 같은 틀·높이를 써서 데이터가 와도 자리가 밀리지 않는다.
// 6초가 넘으면 "평소보다 오래 걸린다" 안내를 덧붙이고, 15초가 넘으면 api.request 가 응답 지연 오류로 바꾼다.
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

import { Icon } from "./Icon";

// 이 시간이 지나도 안 오면 기다리는 중이라고 알려 준다
const SLOW_AFTER_MS = 6_000;

/** 회색 막대 한 개. 길이·높이만 정해 쓴다 */
export function Bone({
  w = "100%",
  h = 14,
  round = false,
  onPanel = false,
  style,
}: {
  w?: number | string;
  h?: number;
  round?: boolean;
  /** 흰 패널 위에 놓을 때. 바탕 위와 대비가 같아지게 색을 한 단계 옅게 */
  onPanel?: boolean;
  style?: CSSProperties;
}) {
  return (
    <span
      className={["sk", round && "sk-round", onPanel && "sk-panel"].filter(Boolean).join(" ")}
      style={{ width: w, height: h, ...style }}
      aria-hidden="true"
    />
  );
}

/** 오래 걸릴 때만 나타나는 안내 한 줄 */
function SlowHint() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  if (!slow) return null;
  return (
    <p className="slow-hint" role="status">
      <Icon name="clock" />
      평소보다 오래 걸리고 있어요. 조금만 기다려 주세요
    </p>
  );
}

/** 뼈대 화면 공통 틀: 화면 읽기 프로그램에는 "불러오는 중"만 알린다 */
function SkeletonPage({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="skeleton" aria-busy="true">
      <span className="sr-only" role="status">
        {label}
      </span>
      <SlowHint />
      {children}
    </div>
  );
}

/** 오늘 시세 묶음 탭 + 지표 카드 자리 */
function BoardSkeleton() {
  return (
    <div className="board" aria-hidden="true">
      <div className="board-tabs">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={i === 0 ? "sk-tab is-on" : "sk-tab"} />
        ))}
      </div>
      <ul className="board-cards">
        {[0, 1, 2, 3, 4].map((i) => (
          <li key={i}>
            <div className="board-card">
              <Bone w="45%" h={12} onPanel />
              <Bone w="80%" h={22} onPanel style={{ marginTop: 9 }} />
              <Bone w="65%" h={11} onPanel style={{ marginTop: 8 }} />
              <Bone h={28} onPanel style={{ marginTop: 10 }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 섹션 머리(아이콘 + 제목) 자리 */
function KickerBone({ w = 90 }: { w?: number }) {
  return <Bone w={w} h={18} style={{ marginBottom: 14 }} />;
}

/** AI 브리핑 한 장 자리: 머리 → 오늘 시세 → 한눈에 → 분야별 한 줄, 넓은 화면은 오른쪽 단까지 */
export function BriefingSkeleton({ board = true }: { board?: boolean }) {
  return (
    <SkeletonPage label="브리핑을 불러오는 중">
      <header className="ai-head">
        <Bone w={92} h={24} round />
        <Bone w="min(260px, 70%)" h={34} style={{ marginTop: 12 }} />
        <Bone w="min(240px, 60%)" h={14} style={{ marginTop: 10 }} />
        <Bone h={58} style={{ marginTop: 14 }} />
      </header>
      {board && (
        <section className="today-board">
          <KickerBone />
          <BoardSkeleton />
        </section>
      )}
      <div className="ai-body">
        <div className="ai-main">
          <section className="lead">
            <KickerBone w={70} />
            <div className="sk-chips">
              <Bone w={64} h={24} round />
              <Bone w={72} h={24} round />
              <Bone w={58} h={24} round />
            </div>
            <ol className="lead-list">
              {["62%", "78%", "54%"].map((last) => (
                <li key={last}>
                  <Bone w={16} h={24} />
                  <span>
                    <Bone h={18} />
                    <Bone h={18} style={{ marginTop: 8 }} />
                    <Bone w={last} h={18} style={{ marginTop: 8 }} />
                  </span>
                </li>
              ))}
            </ol>
          </section>
          <section className="desks">
            <KickerBone w={96} />
            <div className="desk-grid">
              {[0, 1, 2].map((i) => (
                <div key={i} className="desk-card">
                  <Bone w={60} h={16} onPanel />
                  <Bone h={64} onPanel style={{ marginTop: 12 }} />
                  <Bone w="85%" h={18} onPanel style={{ marginTop: 12 }} />
                  <Bone w={90} h={13} onPanel style={{ marginTop: 14 }} />
                </div>
              ))}
            </div>
          </section>
        </div>
        <aside className="ai-rail">
          <section className="bank">
            <KickerBone w={120} />
            <Bone h={16} />
            <Bone h={16} style={{ marginTop: 8 }} />
            <Bone w="70%" h={16} style={{ marginTop: 8 }} />
          </section>
          <section className="term">
            <KickerBone w={110} />
            <Bone w={120} h={28} />
            <Bone h={16} style={{ marginTop: 10 }} />
            <Bone w="80%" h={16} style={{ marginTop: 8 }} />
          </section>
        </aside>
      </div>
    </SkeletonPage>
  );
}

/** 시장 탭 자리: 제목 → 묶음 탭 → 그래프·시장 심리 + 전체 시세 표 */
export function MarketSkeleton() {
  return (
    <SkeletonPage label="시세를 불러오는 중">
      <header className="page-title">
        <Bone w={90} h={36} />
        <Bone w="min(320px, 80%)" h={14} style={{ marginTop: 10 }} />
      </header>
      <BoardSkeleton />
      <div className="market-grid">
        <section className="panel chart-panel">
          <KickerBone w={60} />
          <Bone w="40%" h={18} />
          <Bone w="30%" h={12} style={{ marginTop: 8, marginBottom: 12 }} />
          <Bone h={200} onPanel />
        </section>
        <section className="panel sentiment">
          <KickerBone w={80} />
          <Bone h={180} onPanel />
        </section>
        <section className="panel table-panel">
          <KickerBone w={80} />
          {Array.from({ length: 10 }, (_, i) => (
            <Bone key={i} h={30} onPanel style={{ marginTop: i ? 10 : 0 }} />
          ))}
        </section>
      </div>
    </SkeletonPage>
  );
}

/** 목록(이슈·일정·지난 브리핑) 자리: 왼쪽 네모 + 두 줄 */
export function ListSkeleton({
  rows = 4,
  label = "목록을 불러오는 중",
}: {
  rows?: number;
  label?: string;
}) {
  return (
    <SkeletonPage label={label}>
      <ul className="skeleton-list">
        {Array.from({ length: rows }, (_, i) => (
          <li key={i}>
            <Bone w={44} h={36} />
            <span>
              <Bone w="85%" h={16} />
              <Bone w="55%" h={12} style={{ marginTop: 8 }} />
            </span>
          </li>
        ))}
      </ul>
    </SkeletonPage>
  );
}

/** 그래프·히트맵 판 자리. 판 높이는 바깥(chart-plot·hm-plot)이 정한다 */
export function PlotSkeleton() {
  return <span className="sk plot-skeleton" aria-hidden="true" />;
}
