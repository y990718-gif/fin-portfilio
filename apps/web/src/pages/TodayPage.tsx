// AI 브리핑 탭(첫 화면): 홈 화면 추가 안내, 이슈 띠, 오늘 브리핑.
import { BriefingView } from "../components/BriefingView";
import { InstallGuide } from "../components/InstallGuide";
import { IssueBanner } from "../components/IssueBanner";
import { BriefingSkeleton } from "../components/Skeleton";
import { ErrorMessage } from "../components/Status";
import { api, useApi } from "../lib/api";
import { pushSupport } from "../lib/push";

/** AI 브리핑 탭: 오늘 브리핑의 AI 요약 */
export function TodayPage() {
  const state = useApi(api.latestBriefing, "latest");
  return (
    <>
      {pushSupport() === "needs-install" && <InstallGuide />}
      <IssueBanner />
      {state.status === "loading" && <BriefingSkeleton />}
      {state.status === "error" && (
        <ErrorMessage
          error={state.error}
          onRetry={state.reload}
          emptyText="아직 만들어진 브리핑이 없어요. 평일 아침 7시 30분에 만나요."
        />
      )}
      {state.status === "ready" && <BriefingView briefing={state.data} linked />}
    </>
  );
}
