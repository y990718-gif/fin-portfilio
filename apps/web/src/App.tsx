import { BrowserRouter, Link, NavLink, Route, Routes } from "react-router";

import mark from "./assets/brand/mark.svg";
import { Icon, type IconName } from "./components/Icon";
import { todayLine } from "./lib/format";
import { BriefingPage } from "./pages/BriefingPage";
import { HistoryPage } from "./pages/HistoryPage";
import { SettingsPage } from "./pages/SettingsPage";
import { TodayPage } from "./pages/TodayPage";

const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: "/", label: "오늘", icon: "today" },
  { to: "/briefings", label: "지난 브리핑", icon: "archive" },
  { to: "/settings", label: "설정", icon: "settings" },
];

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

// 넓은 화면: 신문 제호 + 위쪽 메뉴. 좁은 화면(아이폰): 작은 제호 + 아래 탭.
export function App() {
  return (
    <BrowserRouter>
      <header className="masthead">
        <p className="masthead-line">
          <span>{todayLine()}</span>
          <span>매일 아침 경제 뉴스·증시·환율을 5분 안에</span>
        </p>
        <Link to="/" className="brand">
          <img src={mark} alt="" width="64" height="64" />
          아침 경제 브리핑
        </Link>
        <Tabs className="top-nav" />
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
