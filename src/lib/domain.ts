import type { BudgetGroup, TransactionType } from "../types";

export const expenseCategories = [
  { value: "food", label: "吃饭", budgetGroup: "living" },
  { value: "transport", label: "交通", budgetGroup: "living" },
  { value: "daily", label: "日常", budgetGroup: "living" },
  { value: "entertainment", label: "娱乐", budgetGroup: "fun" },
  { value: "learning", label: "学习 / 项目", budgetGroup: "living" },
  { value: "fixed", label: "固定支出", budgetGroup: "fixed" },
  { value: "other", label: "其他", budgetGroup: "living" },
] as const;

export const incomeCategories = [
  { value: "allowance", label: "生活费" },
  { value: "salary", label: "工资 / 兼职" },
  { value: "refund", label: "退款" },
  { value: "bonus", label: "奖金 / 红包" },
  { value: "other_income", label: "其他收入" },
] as const;

export const budgetGroupLabels: Record<BudgetGroup, string> = {
  living: "基础生活",
  fun: "享乐",
  fixed: "固定支出",
};

export function localDate(date = new Date()) {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

export function shiftDate(value: string, days: number) {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + days);
  return localDate(date);
}

export function mondayOf(value: string) {
  const date = new Date(`${value}T12:00:00`);
  const weekday = date.getDay() || 7;
  date.setDate(date.getDate() - weekday + 1);
  return localDate(date);
}

export function monthRange(month: string) {
  const start = `${month}-01`;
  const date = new Date(`${start}T12:00:00`);
  date.setMonth(date.getMonth() + 1);
  date.setDate(0);
  return { start, end: localDate(date) };
}

export function formatMoney(cents: number) {
  return new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" }).format(cents / 100);
}

export function yuanToCents(value: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(value.trim())) return null;
  const [yuan, fraction = ""] = value.trim().split(".");
  const cents = Number(yuan) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

export type QuickDraft = {
  type: TransactionType;
  amountCents: number;
  category: string;
  budgetGroup: BudgetGroup | null;
  description: string;
};

export function parseQuickInput(input: string): QuickDraft | null {
  const amountMatch = input.match(/(?:^|\s)(\d+(?:\.\d{1,2})?)(?:\s|$)/);
  if (!amountMatch) return null;
  const amountCents = yuanToCents(amountMatch[1]);
  if (!amountCents || amountCents <= 0) return null;
  const description = input.replace(amountMatch[0], " ").trim();
  if (!description) return null;
  const incomeRules: Array<[RegExp, string]> = [
    [/退款|退回/, "refund"], [/工资|兼职/, "salary"], [/生活费/, "allowance"], [/红包|奖金/, "bonus"],
  ];
  const income = incomeRules.find(([pattern]) => pattern.test(description));
  if (income) return { type: "income", amountCents, category: income[1], budgetGroup: null, description };
  const rules: Array<[RegExp, string, BudgetGroup]> = [
    [/饭|早餐|午餐|晚餐|饮料|奶茶|外卖/, "food", "living"],
    [/公交|地铁|打车|高铁|机票|交通/, "transport", "living"],
    [/台球|电影|游戏|娱乐|唱歌/, "entertainment", "fun"],
    [/学习|课程|书|数据线|项目/, "learning", "living"],
    [/房租|话费|会员|水费|电费/, "fixed", "fixed"],
  ];
  const match = rules.find(([pattern]) => pattern.test(description));
  return { type: "expense", amountCents, category: match?.[1] ?? "other", budgetGroup: match?.[2] ?? "living", description };
}
