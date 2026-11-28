import type { ReactNode } from "react";

// GPT 문장을 훑어보기 쉽게 한다: 수치는 굵게, 맨 앞 "전망:"은 꼬리표로. 글자 자체는 바꾸지 않는다.
// 요약 규칙(summarize.py)이 추측을 '전망'으로 표시하게 하므로, 꼬리표가 사실과 추측을 갈라 준다.
const FIGURE =
  /[+−-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:\s?(?:%p|%|bp|원|달러|엔|위안|포인트|배))?/g;
const UNIT = /(?:%p|%|bp|원|달러|엔|위안|포인트|배)$/;
const OUTLOOK = /^전망\s*[:：]\s*/;

// "11월"·"10년물"·"S&P 500" 같은 숫자는 건드리지 않고, 소수·천 단위·단위가 붙은 수치만 강조한다
function isFigure(text: string): boolean {
  return /[.,]/.test(text) || UNIT.test(text);
}

/** GPT 문장 한 줄을 수치는 굵게, 앞의 "전망:"은 꼬리표로 바꿔 그린다 */
export function Rich({ text }: { text: string }) {
  const outlook = OUTLOOK.exec(text);
  const body = outlook ? text.slice(outlook[0].length) : text;
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of body.matchAll(FIGURE)) {
    if (!isFigure(match[0])) continue;
    if (match.index > last) parts.push(body.slice(last, match.index));
    parts.push(
      <b key={match.index} className="fig">
        {match[0]}
      </b>,
    );
    last = match.index + match[0].length;
  }
  parts.push(body.slice(last));
  return (
    <>
      {outlook && <span className="tag">전망</span>}
      {parts}
    </>
  );
}
