import { BarChart3, Landmark, NotebookPen, Settings, Sparkles } from "lucide-react";
import { useState } from "react";
import { AssetPage } from "./pages/AssetPage";
import { RecordPage } from "./pages/RecordPage";
import { ReviewPage } from "./pages/ReviewPage";
import { SettingsPage } from "./pages/SettingsPage";
import { TrendPage } from "./pages/TrendPage";

type Tab = "record" | "trend" | "asset" | "review" | "settings";
const tabs = [
  { key: "record", label: "记录", icon: NotebookPen },
  { key: "trend", label: "趋势", icon: BarChart3 },
  { key: "asset", label: "资产", icon: Landmark },
  { key: "review", label: "复盘", icon: Sparkles },
  { key: "settings", label: "设置", icon: Settings },
] as const;

export default function App() {
  const [tab, setTab] = useState<Tab>("record");
  const [toast, setToast] = useState("");

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast((current) => current === message ? "" : current), 3200);
  }

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><i><Landmark size={17} /></i><div><strong>资产与消费</strong><span>MY MONEY LIFE</span></div></div>
      <nav>{tabs.map(({ key, label, icon: Icon }) => <button className={tab === key ? "active" : ""} key={key} onClick={() => setTab(key)}><Icon size={20} /><span>{label}</span></button>)}</nav>
      <div className="sidebar-note"><span>PRIVATE BY DESIGN</span><p>属于你自己的轻量记录空间。</p></div>
    </aside>
    <main className="content">
      {tab === "record" && <RecordPage notify={notify} />}
      {tab === "trend" && <TrendPage notify={notify} />}
      {tab === "asset" && <AssetPage notify={notify} />}
      {tab === "review" && <ReviewPage notify={notify} />}
      {tab === "settings" && <SettingsPage notify={notify} />}
    </main>
    <nav className="bottom-nav">{tabs.map(({ key, label, icon: Icon }) => <button className={tab === key ? "active" : ""} key={key} onClick={() => setTab(key)}><Icon size={20} /><span>{label}</span></button>)}</nav>
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}
