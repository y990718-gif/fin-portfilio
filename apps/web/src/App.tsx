// 앱 뼈대: 위쪽 막대(로고·PC 메뉴·설정·테마 버튼), 탭별 화면 주소, 휴대폰·태블릿용 아래 탭 막대.
import { BrowserRouter, Link, NavLink, Route, Routes } from "react-router";

import mark from "./assets/brand/mark.svg";
import { Icon, type IconName } from "./components/Icon";
import { nextTheme, setTheme, THEME_LABEL, useTheme } from "./lib/theme";
import { BriefingPage } from "./pages/BriefingPage";
import { HistoryPage } from "./pages/HistoryPage";
import { IssuesPage } from "./pages/IssuesPage";
import { MarketPage } from "./pages/MarketPage";
import { SettingsPage } from "./pages/SettingsPage";
import { StudyPage } from "./pages/StudyPage";
import { TodayPage } from "./pages/TodayPage";

// AI 가 쓴 글(AI 브리핑)과 수집한 숫자(시장)를 탭으로 나눈다. 공부(은행 필기·면접)는 매일 보는 곳이라 두 번째.
// 아래 탭 막대는 다섯 칸이 한계라, 자주 안 여는 설정은 위쪽 막대의 아이콘 버튼으로 뺐다
const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: "/", label: "AI 브리핑", icon: "ai" },
  { to: "/study", label: "공부", icon: "study" },
  { to: "/market", label: "시장", icon: "quotes" },
  { to: "/issues", label: "이슈·일정", icon: "calendar" },
  { to: "/briefings", label: "지난 브리핑", icon: "archive" },
];

const THEME_ICON = { system: "system", light: "sun", dark: "moon" } as const;

function Tabs({ className }: { className: string }) {
  return (
    <nav className={className} aria-label="주요 메뉴">
      {TABS.map((tab) => (
        <NavLink key={tab.to} to={tab.to} end={tab.to === "/"} className="tab">
          <Icon name={tab.icon} />
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );
}

function ThemeButton() {
  const theme = useTheme();
  const next = nextTheme(theme);
  return (
    <button
      type="button"
      className="theme-button"
      onClick={() => setTheme(next)}
      aria-label={`화면 테마: ${THEME_LABEL[theme]}. 누르면 ${THEME_LABEL[next]}`}
      title={`화면 테마: ${THEME_LABEL[theme]}`}
    >
      <Icon name={THEME_ICON[theme]} />
    </button>
  );
}

// 위쪽 막대: 로고·메뉴(넓은 화면)·테마 버튼. 좁은 화면(아이폰·태블릿 세로)은 메뉴가 아래 탭으로 간다.
export function App() {
  return (
    <BrowserRouter>
      <header className="masthead">
        <Link to="/" className="brand">
          <img src={mark} alt="" width="64" height="64" />
          아침 경제 브리핑
        </Link>
        <Tabs className="top-nav" />
        <NavLink to="/settings" className="icon-link" aria-label="설정" title="설정">
          <Icon name="settings" />
        </NavLink>
        <ThemeButton />
      </header>
      <main className="page">
        <Routes>
          <Route path="/" element={<TodayPage />} />
          <Route path="/study" element={<StudyPage />} />
          <Route path="/market" element={<MarketPage />} />
          <Route path="/issues" element={<IssuesPage />} />
          <Route path="/briefings" element={<HistoryPage />} />
          <Route path="/briefings/:date" element={<BriefingPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<TodayPage />} />
        </Routes>
      </main>
      <Tabs className="tab-bar" />
    </BrowserRouter>
  );
}
