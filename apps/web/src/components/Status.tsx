// 오류 안내. 화면 전체가 실패하면 그림과 다시 시도 버튼(ErrorMessage), 그래프처럼 한 칸만 실패하면 그 칸 안에 한 줄(InlineError).
// 불러오는 동안은 Skeleton.tsx 의 뼈대 화면을 쓴다.
import { ApiError, REQUEST_TIMEOUT_MS } from "../lib/api";
import { Icon } from "./Icon";
import { OfflineArt, TimeoutArt } from "./Illustration";

function kindOf(error: Error): "timeout" | "offline" | "server" {
  if (error instanceof ApiError && error.kind !== "http") return error.kind;
  return "server";
}

const COPY = {
  timeout: {
    title: "응답이 늦어요",
    body: "서버가 바쁘거나 인터넷이 느린 것 같아요. 잠시 뒤 다시 불러와 주세요.",
    code: `${REQUEST_TIMEOUT_MS / 1000}초 동안 응답 없음`,
  },
  offline: {
    title: "인터넷 연결이 끊겼어요",
    body: "와이파이나 데이터 연결을 확인해 주세요. 연결되면 저절로 다시 불러와요.",
    code: "연결 없음",
  },
  server: {
    title: "잠깐 문제가 생겼어요",
    body: "서버에서 답을 제대로 받지 못했어요. 잠시 뒤 다시 불러와 주세요.",
    code: "",
  },
};

/** 화면 전체 오류. 404 이고 emptyText 가 있으면 오류 대신 "없어요" 안내로 보여 준다 */
export function ErrorMessage({
  error,
  emptyText,
  onRetry,
}: {
  error: Error;
  emptyText?: string;
  onRetry?: () => void;
}) {
  if (error instanceof ApiError && error.status === 404 && emptyText) {
    return <p className="status">{emptyText}</p>;
  }
  const kind = kindOf(error);
  const copy = COPY[kind];
  const code = copy.code || (error instanceof ApiError ? `오류 ${error.status}` : "");
  return (
    <section className="error-state" role="alert">
      {kind === "offline" ? <OfflineArt /> : <TimeoutArt />}
      <h1>{copy.title}</h1>
      <p>{copy.body}</p>
      {onRetry && (
        <button
          type="button"
          className={kind === "offline" ? "secondary" : undefined}
          onClick={onRetry}
        >
          <Icon name="retry" />
          다시 시도
        </button>
      )}
      {code && <p className="error-code">{code}</p>}
    </section>
  );
}

/** 그래프·히트맵처럼 한 칸만 실패했을 때 그 칸 안에 보여 주는 한 줄 */
export function InlineError({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <p className="inline-error" role="alert">
      <span>{text}</span>
      {onRetry && (
        <button type="button" className="link-button" onClick={onRetry}>
          <Icon name="retry" />
          다시 시도
        </button>
      )}
    </p>
  );
}
