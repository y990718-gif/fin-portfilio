import { BrowserRouter, Link, NavLink, Route, Routes } from "react-router";

import mark from "./assets/brand/mark.svg";
import { Icon, type IconName } from "./components/Icon";
import { nextTheme, setTheme, THEME_LABEL, useTheme } from "./lib/theme";
import { BriefingPage } from "./pages/BriefingPage";
import { HistoryPage } from "./pages/HistoryPage";
import { SettingsPage } from "./pages/SettingsPage";
import { TodayPage } from "./pages/TodayPage";

const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: "/", label: "오늘", icon: "today" },
  { to: "/briefings", label: "지난 브리핑", icon: "archive" },
  { to: "/settings", label: "설정", icon: "settings" },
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

// 위쪽 막대: 로고·메뉴(넓은 화면)·테마 버튼. 좁은 화면(아이폰)은 메뉴가 아래 탭으로 간다.
export function App() {
  return (
    <BrowserRouter>
      <header className="masthead">
        <Link to="/" className="brand">
          <img src={mark} alt="" width="64" height="64" />
          아침 경제 브리핑
        </Link>
        <Tabs className="top-nav" />
        <ThemeButton />
      </header>
      <main className="page">
        <Routes>
          <Route path="/" element={<TodayPage />} />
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
