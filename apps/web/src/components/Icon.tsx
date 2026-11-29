// 화면 아이콘. 이모지 대신 src/assets/icons/ 의 SVG 파일을 쓴다.
// 모양만 마스크로 쓰고 색은 글자색(currentColor)을 따르므로, 아이콘 색은 CSS color 로 바꾼다.
// 새 아이콘: 24×24 SVG 를 icons/ 에 넣고 아래 ICONS 에 한 줄 추가한다.
import ai from "../assets/icons/ai.svg";
import alert from "../assets/icons/alert.svg";
import archive from "../assets/icons/archive.svg";
import back from "../assets/icons/back.svg";
import bank from "../assets/icons/bank.svg";
import bell from "../assets/icons/bell.svg";
import calendar from "../assets/icons/calendar.svg";
import check from "../assets/icons/check.svg";
import chevron from "../assets/icons/chevron.svg";
import clock from "../assets/icons/clock.svg";
import company from "../assets/icons/company.svg";
import external from "../assets/icons/external.svg";
import flash from "../assets/icons/flash.svg";
import fx from "../assets/icons/fx.svg";
import gauge from "../assets/icons/gauge.svg";
import globe from "../assets/icons/globe.svg";
import heatmap from "../assets/icons/heatmap.svg";
import home from "../assets/icons/home.svg";
import info from "../assets/icons/info.svg";
import install from "../assets/icons/install.svg";
import interview from "../assets/icons/interview.svg";
import moon from "../assets/icons/moon.svg";
import news from "../assets/icons/news.svg";
import policy from "../assets/icons/policy.svg";
import quotes from "../assets/icons/quotes.svg";
import rates from "../assets/icons/rates.svg";
import retry from "../assets/icons/retry.svg";
import settings from "../assets/icons/settings.svg";
import stocks from "../assets/icons/stocks.svg";
import study from "../assets/icons/study.svg";
import summary from "../assets/icons/summary.svg";
import sun from "../assets/icons/sun.svg";
import system from "../assets/icons/system.svg";
import term from "../assets/icons/term.svg";
import today from "../assets/icons/today.svg";
import won from "../assets/icons/won.svg";

const ICONS = {
  ai,
  alert,
  archive,
  back,
  bank,
  bell,
  calendar,
  check,
  chevron,
  clock,
  company,
  external,
  flash,
  fx,
  gauge,
  globe,
  heatmap,
  home,
  info,
  install,
  interview,
  moon,
  news,
  policy,
  quotes,
  rates,
  retry,
  settings,
  stocks,
  study,
  summary,
  sun,
  system,
  term,
  today,
  won,
};

export type IconName = keyof typeof ICONS;

/** 아이콘 하나. 장식용이라 화면 읽기 프로그램에서는 숨긴다(aria-hidden) */
export function Icon({ name, className }: { name: IconName; className?: string }) {
  const mask = `url("${ICONS[name]}")`;
  return (
    <span
      className={className ? `icon ${className}` : "icon"}
      style={{ maskImage: mask, WebkitMaskImage: mask }}
      aria-hidden="true"
    />
  );
}
