// 화면이 지금 시각을 알아야 할 때(남은 날짜·다음 확인 시각·실시간 여부) 쓰는 훅.
// 렌더 중에 Date.now() 를 부르면 그릴 때마다 값이 달라지므로, 상태로 두고 일정 간격으로만 바꾼다.
import { useEffect, useState } from "react";

export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}
