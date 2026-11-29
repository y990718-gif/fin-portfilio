// 오류 화면 그림: 은행 창구 단말기 콘셉트로 직접 그린 SVG (Claude Design 캔버스 '응답 지연 · 연결 끊김' 시안).
// 선은 글자색(currentColor), 강조는 styles.css 토큰(--marker 형광펜·--accent 초록·--index-red 빨강)이라 다크 모드도 따라간다.

/** 응답 지연: 단말기 화면 속 시계와 번호표. "창구가 잠시 바빠요" */
export function TimeoutArt() {
  return (
    <svg
      className="art"
      width="150"
      height="120"
      viewBox="0 0 120 96"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="square"
      aria-hidden="true"
    >
      <path d="M8 84h104" />
      <rect x="16" y="14" width="62" height="44" rx="3" />
      <path d="M40 58v12M30 70h30" />
      <circle cx="47" cy="36" r="13" className="art-marker" />
      <path d="M47 28v8l6 3.5" />
      <path d="M84 30h22v42l-3.7-3-3.6 3-3.7-3-3.6 3-3.7-3-3.7 3z" className="art-paper" />
      <path d="M89 40h12M89 47h12M89 54h7" />
      <path d="M95 16v6M86 19.5l3.5 4M104 19.5l-3.5 4" className="art-accent" />
    </svg>
  );
}

/** 연결 끊김: 단말기 화면 속 와이파이에 빗금, 빠진 전원 플러그 */
export function OfflineArt() {
  return (
    <svg
      className="art"
      width="150"
      height="120"
      viewBox="0 0 120 96"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="square"
      aria-hidden="true"
    >
      <path d="M8 84h104" />
      <rect x="16" y="14" width="62" height="44" rx="3" />
      <path d="M40 58v12M30 70h30" />
      <path d="M33 34a20 20 0 0 1 28 0M38 39.5a12.5 12.5 0 0 1 18 0" />
      <circle cx="47" cy="45" r="2.2" fill="currentColor" />
      <path d="M31 24l32 28" className="art-red" />
      <path d="M78 44h8a6 6 0 0 1 6 6v8" />
      <path d="M87 58h10v8H87z" className="art-marker" />
      <path d="M90 66v5M94 66v5" />
      <path d="M100 74h8v6h-8zM102 70v4M106 70v4" />
    </svg>
  );
}
