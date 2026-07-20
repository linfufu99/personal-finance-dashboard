export type Row = Record<string, unknown>;

export function mapTransaction(row: Row) {
  return {
    id: String(row.id), date: String(row.date), type: String(row.type), amountCents: Number(row.amount_cents),
    category: String(row.category), budgetGroup: row.budget_group == null ? null : String(row.budget_group),
    description: String(row.description), note: String(row.note || ""), createdAt: String(row.created_at), updatedAt: String(row.updated_at),
  };
}

export function mapAsset(row: Row) {
  const nullable = (value: unknown) => value == null ? null : Number(value);
  return {
    id: String(row.id), date: String(row.date), totalAssetsCents: Number(row.total_assets_cents),
    cashCents: nullable(row.cash_cents), wechatCents: nullable(row.wechat_cents), alipayCents: nullable(row.alipay_cents),
    bankCents: nullable(row.bank_cents), otherCents: nullable(row.other_cents), note: String(row.note || ""),
    createdAt: String(row.created_at), updatedAt: String(row.updated_at),
  };
}

export function daysBetween(start: string, end: string) {
  return Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000);
}

export function shiftDate(date: string, days: number) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function datesInRange(start: string, end: string) {
  return Array.from({ length: daysBetween(start, end) + 1 }, (_, index) => shiftDate(start, index));
}

export function assertRange(start: string, end: string, maximumDays = 366) {
  const span = daysBetween(start, end);
  return span >= 0 && span < maximumDays;
}

export async function readRange(db: D1Database, userId: string, start: string, end: string) {
  const [transactions, totals, assets, budgets] = await db.batch([
    db.prepare(`SELECT id,date,type,amount_cents,category,budget_group,description,note,created_at,updated_at
      FROM transactions WHERE user_id=? AND date BETWEEN ? AND ? ORDER BY date DESC,created_at DESC`).bind(userId, start, end),
    db.prepare("SELECT date,actual_expense_cents,note FROM daily_totals WHERE user_id=? AND date BETWEEN ? AND ? ORDER BY date").bind(userId, start, end),
    db.prepare(`SELECT id,date,total_assets_cents,cash_cents,wechat_cents,alipay_cents,bank_cents,other_cents,note,created_at,updated_at
      FROM asset_snapshots WHERE user_id=? AND date BETWEEN ? AND ? ORDER BY date`).bind(userId, start, end),
    db.prepare("SELECT month,living_budget_cents,fun_budget_cents,fixed_budget_cents,note FROM monthly_budgets WHERE user_id=? AND month BETWEEN ? AND ? ORDER BY month")
      .bind(userId, start.slice(0, 7), end.slice(0, 7)),
  ]);
  return {
    transactions: ((transactions.results || []) as Row[]).map(mapTransaction),
    dailyTotals: (totals.results || []) as Row[],
    assets: ((assets.results || []) as Row[]).map(mapAsset),
    budgets: (budgets.results || []) as Row[],
  };
}

export function aggregateRange(records: Awaited<ReturnType<typeof readRange>>, start: string, end: string) {
  const dates = datesInRange(start, end);
  const expenses = new Map<string, number>();
  const incomes = new Map<string, number>();
  const categories = new Map<string, number>();
  const budgetGroups = { living: 0, fun: 0, fixed: 0 };
  records.transactions.forEach((item) => {
    if (item.type === "expense") {
      expenses.set(item.date, (expenses.get(item.date) || 0) + item.amountCents);
      categories.set(item.category, (categories.get(item.category) || 0) + item.amountCents);
      if (item.budgetGroup === "living" || item.budgetGroup === "fun" || item.budgetGroup === "fixed") budgetGroups[item.budgetGroup] += item.amountCents;
    } else incomes.set(item.date, (incomes.get(item.date) || 0) + item.amountCents);
  });
  const manual = new Map(records.dailyTotals.map((row) => [String(row.date), Number(row.actual_expense_cents)]));
  let unallocatedCents = 0;
  const daily = dates.map((date) => {
    const detail = expenses.get(date) || 0;
    const expenseCents = manual.get(date) ?? detail;
    unallocatedCents += Math.max(0, expenseCents - detail);
    return { date, expenseCents, incomeCents: incomes.get(date) || 0 };
  });
  const expenseCents = daily.reduce((sum, row) => sum + row.expenseCents, 0);
  const incomeCents = daily.reduce((sum, row) => sum + row.incomeCents, 0);
  const highest = daily.reduce<(typeof daily)[number] | null>((best, row) => !best || row.expenseCents > best.expenseCents ? row : best, null);
  return {
    expenseCents, incomeCents, netCashflowCents: incomeCents - expenseCents,
    averageDailyExpenseCents: Math.round(expenseCents / dates.length),
    highestDay: highest && highest.expenseCents > 0 ? { date: highest.date, amountCents: highest.expenseCents } : null,
    unallocatedCents, daily,
    categories: Array.from(categories, ([category, amountCents]) => ({ category, amountCents })).sort((a, b) => b.amountCents - a.amountCents),
    budgetGroups,
  };
}
