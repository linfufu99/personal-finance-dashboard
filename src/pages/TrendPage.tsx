import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { budgetGroupLabels, expenseCategories, formatMoney, incomeCategories, localDate, mondayOf, monthRange, shiftDate, yuanToCents } from "../lib/domain";
import type { Budget, Stats } from "../types";

const categoryLabels = new Map<string, string>([...expenseCategories, ...incomeCategories].map((item) => [item.value, item.label]));

export function TrendPage({ notify }: { notify: (message: string) => void }) {
  const today = localDate();
  const [period, setPeriod] = useState<"week" | "month">("month");
  const [anchor, setAnchor] = useState(today);
  const range = useMemo(() => period === "week" ? { start: mondayOf(anchor), end: shiftDate(mondayOf(anchor), 6) } : monthRange(anchor.slice(0, 7)), [period, anchor]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [budgetStats, setBudgetStats] = useState<Stats | null>(null);
  const [budget, setBudget] = useState<Budget | null>(null);
  const [budgetValues, setBudgetValues] = useState({ living: "", fun: "", fixed: "" });
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const budgetRange = monthRange(anchor.slice(0, 7));
      const [nextStats, nextBudgetStats, budgetResult] = await Promise.all([api.getStats(range.start, range.end), api.getStats(budgetRange.start, budgetRange.end), api.getBudget(anchor.slice(0, 7))]);
      setStats(nextStats); setBudgetStats(nextBudgetStats); setBudget(budgetResult.budget);
      setBudgetValues({
        living: (budgetResult.budget.livingBudgetCents / 100).toFixed(2),
        fun: (budgetResult.budget.funBudgetCents / 100).toFixed(2),
        fixed: (budgetResult.budget.fixedBudgetCents / 100).toFixed(2),
      });
    } catch (error) { notify(error instanceof Error ? error.message : "趋势加载失败"); }
    finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, [range.start, range.end]);

  async function saveBudget() {
    if (!budget) return;
    const living = yuanToCents(budgetValues.living), fun = yuanToCents(budgetValues.fun), fixed = yuanToCents(budgetValues.fixed);
    if (living == null || fun == null || fixed == null) return notify("预算金额格式不正确");
    try { await api.saveBudget({ ...budget, livingBudgetCents: living, funBudgetCents: fun, fixedBudgetCents: fixed }); notify("本月预算已保存"); await load(); }
    catch (error) { notify(error instanceof Error ? error.message : "预算保存失败"); }
  }

  const totalBudget = budget ? budget.livingBudgetCents + budget.funBudgetCents + budget.fixedBudgetCents : 0;
  const previousChange = stats && stats.previous.expenseCents ? Math.round((stats.expenseCents - stats.previous.expenseCents) / stats.previous.expenseCents * 100) : null;
  return <div className="page trend-page">
    <div className="page-heading compact-heading"><div><span className="eyebrow">TRENDS</span><h1>看清钱去了哪里</h1><p>关注趋势和选择，不把预算变成惩罚。</p></div><div className="range-controls"><div className="segmented"><button className={period === "week" ? "selected" : ""} onClick={() => setPeriod("week")}>本周</button><button className={period === "month" ? "selected" : ""} onClick={() => setPeriod("month")}>本月</button></div><input type={period === "month" ? "month" : "date"} value={period === "month" ? anchor.slice(0, 7) : anchor} onChange={(event) => setAnchor(period === "month" ? `${event.target.value}-01` : event.target.value)} /></div></div>
    {loading || !stats || !budgetStats ? <section className="panel loading">正在计算趋势…</section> : <>
      <section className="summary-grid four">
        <Metric label="支出总额" value={formatMoney(stats.expenseCents)} note={previousChange == null ? "暂无上期对比" : `较上期 ${previousChange > 0 ? "+" : ""}${previousChange}%`} />
        <Metric label="收入总额" value={formatMoney(stats.incomeCents)} />
        <Metric label="净现金流" value={formatMoney(stats.netCashflowCents)} />
        <Metric label="日均支出" value={formatMoney(stats.averageDailyExpenseCents)} note={stats.highestDay ? `最高 ${stats.highestDay.date.slice(5)} ${formatMoney(stats.highestDay.amountCents)}` : "暂无支出"} />
      </section>

      <section className="two-column">
        <article className="panel"><div className="panel-heading"><div><span className="eyebrow">DAILY</span><h2>每日支出</h2></div><span className="muted">{range.start} — {range.end}</span></div><BarChart values={stats.daily.map((item) => ({ label: item.date.slice(5), value: item.expenseCents }))} /></article>
        <article className="panel"><span className="eyebrow">CATEGORIES</span><h2>消费类别</h2>{!stats.categories.length ? <p className="empty-state">还没有支出明细</p> : <div className="rank-list">{stats.categories.map((item) => <div key={item.category}><span>{categoryLabels.get(item.category) || item.category}</span><i style={{ width: `${Math.max(4, item.amountCents / stats.categories[0].amountCents * 100)}%` }} /><strong>{formatMoney(item.amountCents)}</strong></div>)}</div>}{stats.unallocatedCents > 0 && <p className="notice">另有 {formatMoney(stats.unallocatedCents)} 为未拆分金额，不强行归入类别或预算组。</p>}</article>
      </section>

      <section className="panel budget-panel"><div className="panel-heading"><div><span className="eyebrow">BUDGET</span><h2>{anchor.slice(0, 7)} 月度预算</h2><p>{totalBudget ? `总预算剩余 ${formatMoney(totalBudget - budgetStats.expenseCents)}` : "设置一个大致边界即可，不需要追求完美。"}</p></div><button className="primary small" onClick={saveBudget}>保存预算</button></div><div className="budget-grid">{(["living", "fun", "fixed"] as const).map((group) => {
        const budgetCents = budget ? budget[`${group}BudgetCents` as keyof Budget] as number : 0;
        const spent = budgetStats.budgetGroups[group];
        return <label className="budget-card" key={group}><span>{budgetGroupLabels[group]}</span><input inputMode="decimal" value={budgetValues[group]} onChange={(event) => setBudgetValues((current) => ({ ...current, [group]: event.target.value }))} /><small>已花 {formatMoney(spent)} · 剩余 {formatMoney(budgetCents - spent)}</small><div className="progress"><i style={{ width: `${budgetCents ? Math.min(100, spent / budgetCents * 100) : 0}%` }} /></div></label>;
      })}</div></section>

      <section className="panel"><span className="eyebrow">ASSETS</span><h2>资产快照趋势</h2>{stats.assets.length < 1 ? <p className="empty-state">记录资产快照后，这里会显示变化。</p> : <BarChart values={stats.assets.map((item) => ({ label: item.date.slice(5), value: item.totalAssetsCents }))} />}</section>
    </>}
  </div>;
}

function Metric({ label, value, note }: { label: string; value: string; note?: string }) { return <article className="summary-card"><span>{label}</span><strong>{value}</strong>{note && <small>{note}</small>}</article>; }

function BarChart({ values }: { values: Array<{ label: string; value: number }> }) {
  const max = Math.max(1, ...values.map((item) => item.value));
  return <div className="bar-chart" aria-label="趋势图">{values.map((item, index) => <div className="chart-column" key={`${item.label}-${index}`} title={`${item.label} ${formatMoney(item.value)}`}><span>{item.value ? formatMoney(item.value).replace("CN¥", "¥") : ""}</span><i style={{ height: `${Math.max(item.value ? 6 : 1, item.value / max * 100)}%` }} /><small>{item.label}</small></div>)}</div>;
}
