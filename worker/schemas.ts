import { z } from "zod";

export const datePattern = /^\d{4}-\d{2}-\d{2}$/;
export const monthPattern = /^\d{4}-\d{2}$/;
export const transactionType = z.enum(["expense", "income"]);
export const budgetGroup = z.enum(["living", "fun", "fixed"]);

export const transactionSchema = z.object({
  date: z.string().regex(datePattern),
  type: transactionType,
  amountCents: z.number().int().positive().max(100_000_000_000),
  category: z.string().min(1).max(60),
  budgetGroup: budgetGroup.nullable(),
  description: z.string().trim().min(1).max(200),
  note: z.string().max(3000).default(""),
}).superRefine((value, context) => {
  if (value.type === "expense" && !value.budgetGroup) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["budgetGroup"], message: "支出必须选择预算归属" });
  }
  if (value.type === "income" && value.budgetGroup !== null) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["budgetGroup"], message: "收入不使用预算归属" });
  }
});

export const dailyTotalSchema = z.object({
  date: z.string().regex(datePattern),
  actualExpenseCents: z.number().int().min(0).max(100_000_000_000),
  note: z.string().max(3000).default(""),
});

const optionalAsset = z.number().int().min(0).max(100_000_000_000).nullable();
export const assetSchema = z.object({
  date: z.string().regex(datePattern),
  totalAssetsCents: z.number().int().min(0).max(100_000_000_000),
  cashCents: optionalAsset,
  wechatCents: optionalAsset,
  alipayCents: optionalAsset,
  bankCents: optionalAsset,
  otherCents: optionalAsset,
  note: z.string().max(3000).default(""),
});

export const budgetSchema = z.object({
  month: z.string().regex(monthPattern),
  livingBudgetCents: z.number().int().min(0).max(100_000_000_000),
  funBudgetCents: z.number().int().min(0).max(100_000_000_000),
  fixedBudgetCents: z.number().int().min(0).max(100_000_000_000),
  note: z.string().max(3000).default(""),
});

export const rangeSchema = z.object({
  start: z.string().regex(datePattern),
  end: z.string().regex(datePattern),
});
