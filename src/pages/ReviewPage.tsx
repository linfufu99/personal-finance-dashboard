import { Download, RefreshCw, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api";
import { localDate, monthRange } from "../lib/domain";
import type { AiReview } from "../types";

export function ReviewPage({ notify }: { notify: (message: string) => void }) {
  const initial = monthRange(localDate().slice(0, 7));
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  const [reviews, setReviews] = useState<AiReview[]>([]);
  const [active, setActive] = useState<AiReview | null>(null);
  const [generating, setGenerating] = useState(false);
  const [includeAi, setIncludeAi] = useState(true);

  async function load() {
    try { const next = (await api.getReviews()).reviews; setReviews(next); if (!active && next[0]) setActive(next[0]); }
    catch (error) { notify(error instanceof Error ? error.message : "复盘记录加载失败"); }
  }
  useEffect(() => { void load(); }, []);

  async function generate(force = false) {
    if (start > end) return notify("开始日期不能晚于结束日期");
    setGenerating(true);
    try { const result = await api.createReview(start, end, force); setActive(result.review); notify(result.review.reused ? "源数据未变化，已打开已有复盘" : "新复盘已保存"); await load(); }
    catch (error) { notify(error instanceof Error ? error.message : "生成失败"); }
    finally { setGenerating(false); }
  }

  function download(format: "md" | "json", all = false) {
    const params = new URLSearchParams({ start, end, format, includeAi: String(includeAi), ...(all ? { scope: "all" } : {}) });
    window.location.href = `/api/export?${params.toString()}`;
  }

  return <div className="page review-page"><div className="page-heading"><span className="eyebrow">REVIEW</span><h1>让记录变成一条规则</h1><p>AI 只能读取你选择范围内的结构化原始数据，不能修改任何记录。</p></div><section className="panel review-controls"><div className="field-grid"><label><span>开始日期</span><input type="date" value={start} onChange={(event) => setStart(event.target.value)} /></label><label><span>结束日期</span><input type="date" value={end} onChange={(event) => setEnd(event.target.value)} /></label></div><div className="action-row"><button className="primary" onClick={() => generate(false)} disabled={generating}><Sparkles size={18} />{generating ? "正在复盘…" : "生成消费复盘"}</button><button onClick={() => generate(true)} disabled={generating}><RefreshCw size={17} />主动生成新版</button></div><p className="muted">同一日期范围且源数据没有变化时，普通生成会复用已有结果；“主动生成新版”始终发起新请求。</p></section><div className="two-column review-layout"><section className="panel review-output"><div className="panel-heading"><div><span className="eyebrow">AI REVIEW</span><h2>{active ? `${active.startDate} — ${active.endDate}` : "尚未生成复盘"}</h2></div></div><div className="markdown-like">{active?.summary || "先选择日期范围，再手动生成。AI 不会自动定时调用。"}</div>{active && <small className="muted">模型：{active.model} · 创建于 {active.createdAt}</small>}</section><aside className="panel history-panel"><span className="eyebrow">HISTORY</span><h2>历史复盘</h2>{!reviews.length ? <p className="empty-state">暂无历史总结</p> : reviews.map((review) => <button className={active?.id === review.id ? "active" : ""} key={review.id} onClick={() => setActive(review)}><strong>{review.startDate} — {review.endDate}</strong><span>{review.createdAt}</span></button>)}</aside></div><section className="panel export-panel"><div><span className="eyebrow">EXPORT</span><h2>导出原始数据</h2><p>Markdown 适合发送给 ChatGPT；JSON 适合备份和迁移。两者都不会包含 API Key。</p></div><label className="check-label"><input type="checkbox" checked={includeAi} onChange={(event) => setIncludeAi(event.target.checked)} />包含已保存的 AI 总结</label><div className="action-row"><button onClick={() => download("md")}><Download size={17} />Markdown</button><button onClick={() => download("json")}><Download size={17} />JSON</button><button onClick={() => download("json", true)}><Download size={17} />全部数据 JSON</button></div></section></div>;
}
