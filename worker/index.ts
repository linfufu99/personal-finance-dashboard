import { Hono } from "hono";
import { z } from "zod";
import { zValidator } from "@hono/zod-validator";
import { assetSchema, budgetSchema, dailyTotalSchema, datePattern, monthPattern, transactionSchema } from "./schemas";
import { aggregateRange, assertRange, daysBetween, mapAsset, mapTransaction, readRange, shiftDate, type Row } from "./lib/data";
import { decrypt, encrypt, sha256 } from "./lib/crypto";

type Bindings = {
  DB: D1Database;
  ASSETS: Fetcher;
  SINGLE_USER_ID: string;
  REQUIRE_ACCESS: string;
  DEEPSEEK_MODEL: string;
  DEEPSEEK_KEY_ENCRYPTION_SECRET: string;
};
type Variables = { userId: string };
const app = new Hono<{ Bindings: Bindings; Variables: Variables }>();

app.use("/api/*", async (context, next) => {
  const accessEmail = context.req.header("Cf-Access-Authenticated-User-Email");
  if (context.env.REQUIRE_ACCESS === "true") {
    if (!accessEmail) return context.json({ error: "请先通过站点登录验证" }, 401);
    context.set("userId", accessEmail.trim().toLowerCase());
  } else {
    context.set("userId", context.env.SINGLE_USER_ID || "owner");
  }
  await next();
});

app.onError((error, context) => {
  console.error(error instanceof Error ? error.message : "Unhandled error");
  return context.json({ error: "服务器处理失败，请稍后重试" }, 500);
});

app.get("/api/health", (context) => context.json({ ok: true }));

app.get("/api/transactions", async (context) => {
  const start = context.req.query("start") || "";
  const end = context.req.query("end") || start;
  if (!datePattern.test(start) || !datePattern.test(end) || !assertRange(start, end)) return context.json({ error: "日期范围不正确" }, 400);
  const type = context.req.query("type");
  const category = context.req.query("category");
  const conditions = ["user_id=?", "date BETWEEN ? AND ?"];
  const bindings: unknown[] = [context.get("userId"), start, end];
  if (type === "expense" || type === "income") { conditions.push("type=?"); bindings.push(type); }
  if (category) { conditions.push("category=?"); bindings.push(category); }
  const rows = await context.env.DB.prepare(`SELECT id,date,type,amount_cents,category,budget_group,description,note,created_at,updated_at
    FROM transactions WHERE ${conditions.join(" AND ")} ORDER BY date DESC,created_at DESC`).bind(...bindings).all<Row>();
  return context.json({ transactions: rows.results.map(mapTransaction) });
});

app.post("/api/transactions", zValidator("json", transactionSchema), async (context) => {
  const body = context.req.valid("json");
  const userId = context.get("userId");
  const conflict = await expenseConflict(context.env.DB, userId, body.date, body.type === "expense" ? body.amountCents : 0);
  if (conflict) return context.json(conflict, 409);
  const id = crypto.randomUUID();
  await context.env.DB.prepare(`INSERT INTO transactions
    (id,user_id,date,type,amount_cents,category,budget_group,description,note) VALUES (?,?,?,?,?,?,?,?,?)`)
    .bind(id, userId, body.date, body.type, body.amountCents, body.category, body.budgetGroup, body.description, body.note).run();
  const row = await readTransaction(context.env.DB, userId, id);
  return context.json({ transaction: mapTransaction(row!) }, 201);
});

app.put("/api/transactions/:id", zValidator("json", transactionSchema), async (context) => {
  const id = context.req.param("id");
  const body = context.req.valid("json");
  const userId = context.get("userId");
  if (!await readTransaction(context.env.DB, userId, id)) return context.json({ error: "流水不存在" }, 404);
  const conflict = await expenseConflict(context.env.DB, userId, body.date, body.type === "expense" ? body.amountCents : 0, id);
  if (conflict) return context.json(conflict, 409);
  await context.env.DB.prepare(`UPDATE transactions SET date=?,type=?,amount_cents=?,category=?,budget_group=?,description=?,note=?,updated_at=CURRENT_TIMESTAMP
    WHERE id=? AND user_id=?`).bind(body.date, body.type, body.amountCents, body.category, body.budgetGroup, body.description, body.note, id, userId).run();
  return context.json({ transaction: mapTransaction((await readTransaction(context.env.DB, userId, id))!) });
});

app.delete("/api/transactions/:id", async (context) => {
  const result = await context.env.DB.prepare("DELETE FROM transactions WHERE id=? AND user_id=?").bind(context.req.param("id"), context.get("userId")).run();
  if (!result.meta.changes) return context.json({ error: "流水不存在" }, 404);
  return context.json({ ok: true });
});

app.get("/api/daily-total", async (context) => {
  const date = context.req.query("date") || "";
  if (!datePattern.test(date)) return context.json({ error: "日期格式不正确" }, 400);
  const row = await context.env.DB.prepare("SELECT date,actual_expense_cents,note FROM daily_totals WHERE user_id=? AND date=?")
    .bind(context.get("userId"), date).first<Row>();
  return context.json({ dailyTotal: row ? { date: String(row.date), actualExpenseCents: Number(row.actual_expense_cents), note: String(row.note || "") } : null });
});

app.put("/api/daily-total", zValidator("json", dailyTotalSchema), async (context) => {
  const body = context.req.valid("json");
  const userId = context.get("userId");
  const detail = await detailExpense(context.env.DB, userId, body.date);
  if (body.actualExpenseCents < detail) return context.json({ error: "实际支出不能小于当日支出明细合计", code: "DAILY_TOTAL_BELOW_DETAILS", detailExpenseCents: detail }, 409);
  await context.env.DB.prepare(`INSERT INTO daily_totals(user_id,date,actual_expense_cents,note) VALUES (?,?,?,?)
    ON CONFLICT(user_id,date) DO UPDATE SET actual_expense_cents=excluded.actual_expense_cents,note=excluded.note,updated_at=CURRENT_TIMESTAMP`)
    .bind(userId, body.date, body.actualExpenseCents, body.note).run();
  return context.json({ ok: true });
});

app.delete("/api/daily-total", async (context) => {
  const date = context.req.query("date") || "";
  if (!datePattern.test(date)) return context.json({ error: "日期格式不正确" }, 400);
  await context.env.DB.prepare("DELETE FROM daily_totals WHERE user_id=? AND date=?").bind(context.get("userId"), date).run();
  return context.json({ ok: true });
});

app.get("/api/day", async (context) => {
  const date = context.req.query("date") || "";
  if (!datePattern.test(date)) return context.json({ error: "日期格式不正确" }, 400);
  const userId = context.get("userId");
  const monthStart = `${date.slice(0, 7)}-01`;
  const monthEnd = monthLastDay(date.slice(0, 7));
  const [dayRecords, monthRecords, budget] = await Promise.all([
    readRange(context.env.DB, userId, date, date),
    readRange(context.env.DB, userId, monthStart, monthEnd),
    readBudget(context.env.DB, userId, date.slice(0, 7)),
  ]);
  const dayStats = aggregateRange(dayRecords, date, date);
  const monthStats = aggregateRange(monthRecords, monthStart, monthEnd);
  const actual = dayRecords.dailyTotals[0]?.actual_expense_cents;
  const detail = dayRecords.transactions.filter((item) => item.type === "expense").reduce((sum, item) => sum + item.amountCents, 0);
  return context.json({
    date, transactions: dayRecords.transactions, detailExpenseCents: detail,
    incomeCents: dayStats.incomeCents, actualExpenseCents: actual == null ? null : Number(actual),
    dailyTotalNote: String(dayRecords.dailyTotals[0]?.note || ""),
    effectiveExpenseCents: dayStats.expenseCents, unallocatedCents: dayStats.unallocatedCents,
    monthExpenseCents: monthStats.expenseCents,
    monthBudgetCents: budget ? Number(budget.living_budget_cents) + Number(budget.fun_budget_cents) + Number(budget.fixed_budget_cents) : 0,
  });
});

app.get("/api/budgets", async (context) => {
  const month = context.req.query("month") || "";
  if (!monthPattern.test(month)) return context.json({ error: "月份格式不正确" }, 400);
  const row = await readBudget(context.env.DB, context.get("userId"), month);
  return context.json({ budget: row ? mapBudget(row) : { month, livingBudgetCents: 0, funBudgetCents: 0, fixedBudgetCents: 0, note: "" } });
});

app.put("/api/budgets", zValidator("json", budgetSchema), async (context) => {
  const body = context.req.valid("json");
  await context.env.DB.prepare(`INSERT INTO monthly_budgets(user_id,month,living_budget_cents,fun_budget_cents,fixed_budget_cents,note)
    VALUES (?,?,?,?,?,?) ON CONFLICT(user_id,month) DO UPDATE SET living_budget_cents=excluded.living_budget_cents,
    fun_budget_cents=excluded.fun_budget_cents,fixed_budget_cents=excluded.fixed_budget_cents,note=excluded.note,updated_at=CURRENT_TIMESTAMP`)
    .bind(context.get("userId"), body.month, body.livingBudgetCents, body.funBudgetCents, body.fixedBudgetCents, body.note).run();
  return context.json({ ok: true });
});

app.get("/api/assets", async (context) => {
  const start = context.req.query("start") || "0000-01-01";
  const end = context.req.query("end") || "9999-12-31";
  if (!datePattern.test(start) || !datePattern.test(end) || start > end) return context.json({ error: "日期范围不正确" }, 400);
  const rows = await context.env.DB.prepare(`SELECT id,date,total_assets_cents,cash_cents,wechat_cents,alipay_cents,bank_cents,other_cents,note,created_at,updated_at
    FROM asset_snapshots WHERE user_id=? AND date BETWEEN ? AND ? ORDER BY date DESC,created_at DESC`)
    .bind(context.get("userId"), start, end).all<Row>();
  return context.json({ assets: rows.results.map(mapAsset) });
});

app.post("/api/assets", zValidator("json", assetSchema), async (context) => {
  const body = context.req.valid("json");
  const id = crypto.randomUUID();
  try {
    await writeAsset(context.env.DB, context.get("userId"), id, body, false);
  } catch (error) {
    if (String(error).includes("UNIQUE")) return context.json({ error: "这一天已经有资产快照，请编辑原记录" }, 409);
    throw error;
  }
  return context.json({ asset: mapAsset((await readAsset(context.env.DB, context.get("userId"), id))!) }, 201);
});

app.put("/api/assets/:id", zValidator("json", assetSchema), async (context) => {
  const id = context.req.param("id");
  const userId = context.get("userId");
  if (!await readAsset(context.env.DB, userId, id)) return context.json({ error: "资产快照不存在" }, 404);
  try { await writeAsset(context.env.DB, userId, id, context.req.valid("json"), true); }
  catch (error) {
    if (String(error).includes("UNIQUE")) return context.json({ error: "这一天已经有另一份资产快照" }, 409);
    throw error;
  }
  return context.json({ asset: mapAsset((await readAsset(context.env.DB, userId, id))!) });
});

app.delete("/api/assets/:id", async (context) => {
  const result = await context.env.DB.prepare("DELETE FROM asset_snapshots WHERE id=? AND user_id=?").bind(context.req.param("id"), context.get("userId")).run();
  if (!result.meta.changes) return context.json({ error: "资产快照不存在" }, 404);
  return context.json({ ok: true });
});

app.get("/api/stats", async (context) => {
  const start = context.req.query("start") || "";
  const end = context.req.query("end") || "";
  if (!datePattern.test(start) || !datePattern.test(end) || !assertRange(start, end)) return context.json({ error: "日期范围不正确" }, 400);
  const span = daysBetween(start, end) + 1;
  const previousEnd = shiftDate(start, -1);
  const previousStart = shiftDate(previousEnd, -(span - 1));
  const userId = context.get("userId");
  const [currentRecords, previousRecords] = await Promise.all([
    readRange(context.env.DB, userId, start, end), readRange(context.env.DB, userId, previousStart, previousEnd),
  ]);
  const current = aggregateRange(currentRecords, start, end);
  const previous = aggregateRange(previousRecords, previousStart, previousEnd);
  return context.json({ start, end, ...current, previous: {
    expenseCents: previous.expenseCents, incomeCents: previous.incomeCents, netCashflowCents: previous.netCashflowCents,
  }, assets: currentRecords.assets.map((asset) => ({ date: asset.date, totalAssetsCents: asset.totalAssetsCents })) });
});

app.get("/api/settings/deepseek", async (context) => {
  const row = await context.env.DB.prepare("SELECT updated_at FROM user_secrets WHERE user_id=? AND provider='deepseek'").bind(context.get("userId")).first<Row>();
  return context.json({ configured: Boolean(row), updatedAt: row ? String(row.updated_at) : null });
});

app.put("/api/settings/deepseek", zValidator("json", z.object({ apiKey: z.string().trim().min(10).max(300) })), async (context) => {
  const { apiKey } = context.req.valid("json");
  const validation = await fetch("https://api.deepseek.com/models", { headers: { Authorization: `Bearer ${apiKey}` } });
  if (!validation.ok) return context.json({ error: "API Key 验证失败，请检查后重试" }, 400);
  const encrypted = await encrypt(apiKey, context.env.DEEPSEEK_KEY_ENCRYPTION_SECRET);
  await context.env.DB.prepare(`INSERT INTO user_secrets(user_id,provider,encrypted_value,updated_at) VALUES (?,?,?,CURRENT_TIMESTAMP)
    ON CONFLICT(user_id,provider) DO UPDATE SET encrypted_value=excluded.encrypted_value,updated_at=CURRENT_TIMESTAMP`)
    .bind(context.get("userId"), "deepseek", encrypted).run();
  return context.json({ ok: true });
});

app.delete("/api/settings/deepseek", async (context) => {
  await context.env.DB.prepare("DELETE FROM user_secrets WHERE user_id=? AND provider='deepseek'").bind(context.get("userId")).run();
  return context.json({ ok: true });
});

const reviewSchema = z.object({ start: z.string().regex(datePattern), end: z.string().regex(datePattern), force: z.boolean().default(false) });
app.post("/api/ai/review", zValidator("json", reviewSchema), async (context) => {
  const { start, end, force } = context.req.valid("json");
  if (!assertRange(start, end, 94)) return context.json({ error: "AI 复盘范围应为 1—93 天" }, 400);
  const userId = context.get("userId");
  const records = await readRange(context.env.DB, userId, start, end);
  if (!records.transactions.length && !records.dailyTotals.length && !records.assets.length) return context.json({ error: "所选范围还没有可复盘的数据" }, 400);
  const source = JSON.stringify({ start, end, ...records });
  if (source.length > 120_000) return context.json({ error: "所选数据过多，请缩短日期范围" }, 413);
  const sourceHash = await sha256(source);
  if (!force) {
    const existing = await context.env.DB.prepare(`SELECT id,start_date,end_date,summary,model,source_hash,created_at FROM ai_reviews
      WHERE user_id=? AND start_date=? AND end_date=? AND source_hash=? ORDER BY created_at DESC LIMIT 1`)
      .bind(userId, start, end, sourceHash).first<Row>();
    if (existing) return context.json({ review: { ...mapReview(existing), reused: true } });
  }
  const secret = await context.env.DB.prepare("SELECT encrypted_value FROM user_secrets WHERE user_id=? AND provider='deepseek'").bind(userId).first<{ encrypted_value: string }>();
  if (!secret) return context.json({ error: "请先在设置中保存 DeepSeek API Key" }, 400);
  const apiKey = await decrypt(secret.encrypted_value, context.env.DEEPSEEK_KEY_ENCRYPTION_SECRET);
  const model = context.env.DEEPSEEK_MODEL || "deepseek-chat";
  const response = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, temperature: 0.25, messages: [
      { role: "system", content: "你是克制、具体的个人消费复盘助手。只能依据用户提供的结构化原始数据，不得虚构。区分事实与建议，不羞辱消费。依次回答：主要花费、真实体验或效率、可能的无意识消费、享乐预算状态、基础与固定支出、收支与资产变化是否一致、下一周期最值得尝试的一条规则。" },
      { role: "user", content: `请复盘 ${start} 至 ${end} 的数据：\n${source}` },
    ] }),
  });
  if (!response.ok) return context.json({ error: "DeepSeek 请求失败，请检查余额或稍后重试" }, 502);
  const result = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
  const summary = result.choices?.[0]?.message?.content?.trim();
  if (!summary) return context.json({ error: "没有收到有效复盘" }, 502);
  const id = crypto.randomUUID();
  await context.env.DB.prepare("INSERT INTO ai_reviews(id,user_id,start_date,end_date,summary,model,source_hash) VALUES (?,?,?,?,?,?,?)")
    .bind(id, userId, start, end, summary, model, sourceHash).run();
  const row = await context.env.DB.prepare("SELECT id,start_date,end_date,summary,model,source_hash,created_at FROM ai_reviews WHERE id=? AND user_id=?").bind(id, userId).first<Row>();
  return context.json({ review: mapReview(row!) }, 201);
});

app.get("/api/ai/reviews", async (context) => {
  const rows = await context.env.DB.prepare(`SELECT id,start_date,end_date,summary,model,source_hash,created_at
    FROM ai_reviews WHERE user_id=? ORDER BY created_at DESC LIMIT 100`).bind(context.get("userId")).all<Row>();
  return context.json({ reviews: rows.results.map(mapReview) });
});

app.get("/api/export", async (context) => {
  let start = context.req.query("start") || "";
  let end = context.req.query("end") || "";
  const format = context.req.query("format") === "json" ? "json" : "md";
  const includeAi = context.req.query("includeAi") !== "false";
  const userId = context.get("userId");
  const allScope = context.req.query("scope") === "all";
  if (allScope) {
    const bounds = await context.env.DB.prepare(`SELECT MIN(date) start_date,MAX(date) end_date FROM (
      SELECT date FROM transactions WHERE user_id=? UNION ALL SELECT date FROM daily_totals WHERE user_id=? UNION ALL SELECT date FROM asset_snapshots WHERE user_id=?)`)
      .bind(userId, userId, userId).first<Row>();
    const today = new Date().toISOString().slice(0, 10);
    start = bounds?.start_date ? String(bounds.start_date) : today;
    end = bounds?.end_date ? String(bounds.end_date) : today;
  }
  if (!datePattern.test(start) || !datePattern.test(end) || !(allScope ? start <= end && daysBetween(start, end) < 36_525 : assertRange(start, end))) return context.json({ error: "导出日期范围不正确" }, 400);
  const records = await readRange(context.env.DB, userId, start, end);
  const stats = aggregateRange(records, start, end);
  const reviewRows = includeAi ? await context.env.DB.prepare(`SELECT id,start_date,end_date,summary,model,source_hash,created_at FROM ai_reviews
    WHERE user_id=? AND start_date>=? AND end_date<=? ORDER BY created_at`).bind(userId, start, end).all<Row>() : { results: [] as Row[] };
  const reviews = reviewRows.results.map(mapReview);
  if (format === "json") {
    return new Response(JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), start, end, stats, ...records, aiReviews: reviews }, null, 2), {
      headers: downloadHeaders("application/json", `finance-records-${start}-${end}.json`),
    });
  }
  return new Response(markdownExport(start, end, records, stats, reviews), {
    headers: downloadHeaders("text/markdown", `finance-records-${start}-${end}.md`),
  });
});

async function readTransaction(db: D1Database, userId: string, id: string) {
  return db.prepare(`SELECT id,date,type,amount_cents,category,budget_group,description,note,created_at,updated_at
    FROM transactions WHERE id=? AND user_id=?`).bind(id, userId).first<Row>();
}

async function detailExpense(db: D1Database, userId: string, date: string, excludeId?: string) {
  const sql = `SELECT COALESCE(SUM(amount_cents),0) total FROM transactions WHERE user_id=? AND date=? AND type='expense'${excludeId ? " AND id<>?" : ""}`;
  const row = await db.prepare(sql).bind(...(excludeId ? [userId, date, excludeId] : [userId, date])).first<{ total: number }>();
  return Number(row?.total || 0);
}

async function expenseConflict(db: D1Database, userId: string, date: string, addedCents: number, excludeId?: string) {
  if (!addedCents) return null;
  const total = await db.prepare("SELECT actual_expense_cents FROM daily_totals WHERE user_id=? AND date=?").bind(userId, date).first<{ actual_expense_cents: number }>();
  if (!total) return null;
  const nextDetail = await detailExpense(db, userId, date, excludeId) + addedCents;
  if (nextDetail <= Number(total.actual_expense_cents)) return null;
  return { error: "保存后支出明细将超过当日实际支出，请先调整或清除实际总额", code: "DETAILS_EXCEED_DAILY_TOTAL", detailExpenseCents: nextDetail, actualExpenseCents: Number(total.actual_expense_cents) };
}

async function readBudget(db: D1Database, userId: string, month: string) {
  return db.prepare("SELECT month,living_budget_cents,fun_budget_cents,fixed_budget_cents,note FROM monthly_budgets WHERE user_id=? AND month=?").bind(userId, month).first<Row>();
}

function mapBudget(row: Row) {
  return { month: String(row.month), livingBudgetCents: Number(row.living_budget_cents), funBudgetCents: Number(row.fun_budget_cents), fixedBudgetCents: Number(row.fixed_budget_cents), note: String(row.note || "") };
}

function monthLastDay(month: string) {
  const date = new Date(`${month}-01T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + 1);
  date.setUTCDate(0);
  return date.toISOString().slice(0, 10);
}

async function readAsset(db: D1Database, userId: string, id: string) {
  return db.prepare(`SELECT id,date,total_assets_cents,cash_cents,wechat_cents,alipay_cents,bank_cents,other_cents,note,created_at,updated_at
    FROM asset_snapshots WHERE id=? AND user_id=?`).bind(id, userId).first<Row>();
}

type AssetInput = z.infer<typeof assetSchema>;
async function writeAsset(db: D1Database, userId: string, id: string, body: AssetInput, update: boolean) {
  const values = [body.date, body.totalAssetsCents, body.cashCents, body.wechatCents, body.alipayCents, body.bankCents, body.otherCents, body.note];
  if (update) return db.prepare(`UPDATE asset_snapshots SET date=?,total_assets_cents=?,cash_cents=?,wechat_cents=?,alipay_cents=?,bank_cents=?,other_cents=?,note=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=?`)
    .bind(...values, id, userId).run();
  return db.prepare(`INSERT INTO asset_snapshots(id,user_id,date,total_assets_cents,cash_cents,wechat_cents,alipay_cents,bank_cents,other_cents,note)
    VALUES (?,?,?,?,?,?,?,?,?,?)`).bind(id, userId, ...values).run();
}

function mapReview(row: Row) {
  return { id: String(row.id), startDate: String(row.start_date), endDate: String(row.end_date), summary: String(row.summary), model: String(row.model), sourceHash: String(row.source_hash), createdAt: String(row.created_at) };
}

function downloadHeaders(contentType: string, filename: string) {
  return { "Content-Type": `${contentType}; charset=utf-8`, "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store" };
}

function money(cents: number) { return `¥${(cents / 100).toFixed(2)}`; }
function markdownExport(start: string, end: string, records: Awaited<ReturnType<typeof readRange>>, stats: ReturnType<typeof aggregateRange>, reviews: ReturnType<typeof mapReview>[]) {
  const lines = [
    `# 资产与消费记录 ${start}—${end}`, "", "## 汇总", "",
    `- 收入：${money(stats.incomeCents)}`, `- 支出：${money(stats.expenseCents)}`, `- 净现金流：${money(stats.netCashflowCents)}`,
    `- 未拆分金额：${money(stats.unallocatedCents)}`, "", "## 分类汇总", "",
    ...stats.categories.map((item) => `- ${item.category}：${money(item.amountCents)}`), "", "## 每日记录", "",
  ];
  stats.daily.forEach((day) => {
    const transactions = records.transactions.filter((item) => item.date === day.date);
    const detail = transactions.filter((item) => item.type === "expense").reduce((sum, item) => sum + item.amountCents, 0);
    lines.push(`### ${day.date}`, "", `- 实际支出：${money(day.expenseCents)}`, `- 明细合计：${money(detail)}`, `- 未拆分：${money(Math.max(0, day.expenseCents - detail))}`, `- 收入：${money(day.incomeCents)}`);
    transactions.forEach((item) => lines.push(`- ${item.type === "expense" ? "支出" : "收入"}｜${item.description}｜${money(item.amountCents)}｜${item.category}${item.note ? `｜${item.note}` : ""}`));
    lines.push("");
  });
  lines.push("## 预算", "");
  records.budgets.forEach((row) => lines.push(`- ${row.month}：基础 ${money(Number(row.living_budget_cents))}；享乐 ${money(Number(row.fun_budget_cents))}；固定 ${money(Number(row.fixed_budget_cents))}`));
  lines.push("", "## 资产快照", "");
  records.assets.forEach((asset) => lines.push(`- ${asset.date}：${money(asset.totalAssetsCents)}${asset.note ? `｜${asset.note}` : ""}`));
  if (reviews.length) {
    lines.push("", "## AI 复盘", "");
    reviews.forEach((review) => lines.push(`### ${review.startDate}—${review.endDate}`, "", review.summary, ""));
  }
  return lines.join("\n");
}

export default app;
