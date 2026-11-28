// 불러오는 중·오류 안내 한 줄. 모든 탭이 같은 문구와 모양을 쓴다.
import { ApiError } from "../lib/api";

/** 데이터를 받는 동안 보여 주는 안내 */
export function Loading() {
  return <p className="status loading">불러오는 중…</p>;
}

/** 오류 안내. 404 이고 emptyText 가 있으면 오류 대신 "없어요" 안내로 보여 준다 */
export function ErrorMessage({ error, emptyText }: { error: Error; emptyText?: string }) {
  if (error instanceof ApiError && error.status === 404 && emptyText) {
    return <p className="status">{emptyText}</p>;
  }
  return (
    <p className="status error">{error.message || "문제가 생겼어요. 잠시 후 다시 열어 주세요."}</p>
  );
}
