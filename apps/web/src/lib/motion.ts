// 그래프·게이지 등장 움직임 공용. 화면에 들어올 때 한 번만 움직이고, 움직임 줄이기 설정이면 바로 끝 모습을 보여 준다.
// 움직임 자체는 styles.css 의 .reveal 블록(CSS 애니메이션)이 맡고, 여기서는 시작 시점과 숫자 세기만 다룬다.
import { useEffect, useState, type RefObject } from "react";

/** 아이폰 "동작 줄이기"·OS 움직임 줄이기 설정 */
export function reducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * ref 요소가 화면에 들어왔는지. 한 번 들어오면 계속 true 다. ref 는 폭 재기(useWidth)와 같이 써도 된다.
 * 모바일에서는 시장 심리 패널이 한참 아래라, 불러오자마자 움직이면 내려가기 전에 끝나 버린다
 */
export function useInView(ref: RefObject<Element | null>, threshold = 0.25): boolean {
  const [shown, setShown] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    const el = ref.current;
    if (!el || shown) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          observer.disconnect();
        }
      },
      { threshold },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, shown, threshold]);
  return shown;
}

/** 0 에서 target 까지 숫자를 세어 올린다 (run 이 true 가 된 뒤 duration 동안, 끝으로 갈수록 느리게) */
export function useCountUp(target: number, run: boolean, duration = 1100): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!run || reducedMotion()) return;
    const start = performance.now();
    let frame = 0;
    const step = (t: number) => {
      const p = Math.min((t - start) / duration, 1);
      setValue(target * (1 - (1 - p) ** 3));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, run, duration]);
  return reducedMotion() ? target : value;
}
