import { ArrowLeft, ArrowRight, Edit3, Plus, ReceiptText, Trash2, WandSparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api";
import { Modal } from "../components/Modal";
import { TransactionForm, type TransactionInput } from "../components/TransactionForm";
import { expenseCategories, formatMoney, incomeCategories, parseQuickInput, shiftDate, yuanToCents } from "../lib/domain";
import type { DayData, Transaction } from "../types";

const categoryLabels = new Map<string, string>([...expenseCategories, ...incomeCategories].map((item) => [item.value, item.label]));

export function RecordPage({ notify }: { notify: (message: string) => void }) {
  const [date, setDate] = useState(() => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10));
  const [data, setData] = useState<DayData | null>(null);
  const [loading, setLoading] = useState(true);
  const [quick, setQuick] = useState("");
  const [editing, setEditing] = useState<TransactionInput | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showTotal, setShowTotal] = useState(false);
  const [actualTotal, setActualTotal] = useState("");
  const [totalNote, setTotalNote] = useState("");

  async function load() {
    setLoading(true);
    try {
      const next = await api.getDay(date);
      setData(next);
      setActualTotal(next.actualExpenseCents == null ? "" : (next.actualExpenseCents / 100).toFixed(2));
      setTotalNote(next.dailyTotalNote);
    } catch (error) { notify(error instanceof Error ? error.message : "加载失败"); }
    finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, [date]);

  function startQuick() {
    const draft = parseQuickInput(quick);
    if (!draft) return notify("没有识别到“内容 + 金额”，请改用完整表单");
    setEditing({ date, note: "", ...draft });
    setEditingId(null);
  }

  async function saveTransaction(value: TransactionInput) {
    setSaving(true);
    try {
      if (editingId) await api.updateTransaction(editingId, value);
      else await api.createTransaction(value);
      setEditing(null); setEditingId(null); setQuick("");
      notify(editingId ? "流水已更新" : "已记一笔");
      await load();
    } catch (error) { notify(error instanceof Error ? error.message : "保存失败"); }
    finally { setSaving(false); }
  }

  function edit(item: Transaction) {
    setEditing({ date: item.date, type: item.type, amountCents: item.amountCents, category: item.category, budgetGroup: item.budgetGroup, description: item.description, note: item.note });
    setEditingId(item.id);
  }

  async function remove(item: Transaction) {
    if (!window.confirm(`确定删除“${item.description}”吗？此操作不能撤销。`)) return;
    try { await api.deleteTransaction(item.id); notify("流水已删除"); await load(); }
    catch (error) { notify(error instanceof Error ? error.message : "删除失败"); }
  }

  async function saveTotal() {
    const cents = yuanToCents(actualTotal);
    if (cents == null) return notify("请输入正确的实际支出金额");
    try { await api.saveDailyTotal({ date, actualExpenseCents: cents, note: totalNote }); setShowTotal(false); notify("每日实际支出已保存"); await load(); }
    catch (error) { notify(error instanceof Error ? error.message : "保存失败"); }
  }

  async function clearTotal() {
    if (!window.confirm("清除后，当日实际支出将自动等于支出明细合计。继续吗？")) return;
    try { await api.deleteDailyTotal(date); setShowTotal(false); setTotalNote(""); notify("已改为按明细计算"); await load(); }
    catch (error) { notify(error instanceof Error ? error.message : "清除失败"); }
  }

  return <div className="page record-page">
    <div className="page-heading compact-heading">
      <div><span className="eyebrow">TODAY</span><h1>轻松记下今天</h1><p>可以只记总额，也可以留下几笔重要明细。</p></div>
      <div className="date-switcher"><button onClick={() => setDate(shiftDate(date, -1))}><ArrowLeft size={18} /></button><input type="date" value={date} onChange={(event) => setDate(event.target.value)} /><button onClick={() => setDate(shiftDate(date, 1))}><ArrowRight size={18} /></button></div>
    </div>

    {loading || !data ? <section className="panel loading">正在整理这一天…</section> : <>
      <section className="summary-grid four">
        <SummaryCard label="今日实际支出" value={formatMoney(data.effectiveExpenseCents)} />
        <SummaryCard label="今日明细合计" value={formatMoney(data.detailExpenseCents)} />
        <SummaryCard label="今日未拆分" value={formatMoney(data.unallocatedCents)} accent={data.unallocatedCents > 0} />
        <SummaryCard label="本月预算剩余" value={data.monthBudgetCents ? formatMoney(data.monthBudgetCents - data.monthExpenseCents) : "未设置"} />
      </section>

      <section className="quick-card">
        <div className="quick-title"><WandSparkles size={20} /><div><strong>快速记一笔</strong><small>输入后会先让你确认，不会直接保存</small></div></div>
        <div className="quick-input"><input value={quick} onChange={(event) => setQuick(event.target.value)} onKeyDown={(event) => event.key === "Enter" && startQuick()} placeholder="例如：午饭 16" /><button className="primary" onClick={startQuick}>解析</button></div>
        <div className="examples">试试：午饭 16　打台球 25　生活费 1000　退款 28</div>
      </section>

      <section className="panel daily-total-card">
        <div><span className="eyebrow">ACTUAL TOTAL</span><h2>当日实际总花费</h2><p>{data.actualExpenseCents == null ? "当前未手工填写，自动使用支出明细合计。" : `已手工填写，未拆分 ${formatMoney(data.unallocatedCents)} 单独展示。`}</p></div>
        <button onClick={() => setShowTotal(true)}>{data.actualExpenseCents == null ? "填写总额" : "修改总额"}</button>
      </section>

      <section className="panel transaction-panel">
        <div className="panel-heading"><div><span className="eyebrow">FLOW</span><h2>今日流水</h2></div><button className="primary small" onClick={() => { setEditing({ date, type: "expense", amountCents: 0, category: "food", budgetGroup: "living", description: "", note: "" }); setEditingId(null); }}><Plus size={17} />完整表单</button></div>
        {!data.transactions.length ? <div className="empty-state"><ReceiptText size={34} /><p>今天还没有明细。只填每日总额也完全可以。</p></div> : <div className="transaction-list">{data.transactions.map((item) => <article className="transaction-row" key={item.id}>
          <div className={`transaction-mark ${item.type}`} />
          <div className="transaction-main"><strong>{item.description}</strong><span>{categoryLabels.get(item.category) || item.category}{item.note ? ` · ${item.note}` : ""}</span></div>
          <div className={`transaction-amount ${item.type}`}>{item.type === "income" ? "+" : "−"}{formatMoney(item.amountCents)}</div>
          <button className="icon-button" onClick={() => edit(item)} aria-label="编辑"><Edit3 size={17} /></button>
          <button className="icon-button danger" onClick={() => remove(item)} aria-label="删除"><Trash2 size={17} /></button>
        </article>)}</div>}
      </section>
    </>}

    {editing && <Modal title={editingId ? "编辑流水" : quick ? "确认解析结果" : "完整记录"} onClose={() => { setEditing(null); setEditingId(null); }}><TransactionForm initial={editing} date={date} onSave={saveTransaction} onCancel={() => { setEditing(null); setEditingId(null); }} saving={saving} /></Modal>}
    {showTotal && <Modal title="当日实际总花费" onClose={() => setShowTotal(false)}><div className="form-stack"><p className="muted">不能小于当日支出明细合计 {formatMoney(data?.detailExpenseCents || 0)}。</p><label><span>实际支出（元）</span><input inputMode="decimal" value={actualTotal} onChange={(event) => setActualTotal(event.target.value)} autoFocus /></label><label><span>备注（可选）</span><textarea value={totalNote} onChange={(event) => setTotalNote(event.target.value)} /></label><div className="form-actions">{data?.actualExpenseCents != null && <button className="danger-text" onClick={clearTotal}>清除总额</button>}<button className="primary" onClick={saveTotal}>保存</button></div></div></Modal>}
  </div>;
}

function SummaryCard({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return <article className={`summary-card${accent ? " accent" : ""}`}><span>{label}</span><strong>{value}</strong></article>;
}
