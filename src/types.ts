export type TransactionType = "expense" | "income";
export type BudgetGroup = "living" | "fun" | "fixed";

export type Transaction = {
  id: string;
  date: string;
  type: TransactionType;
  amountCents: number;
  category: string;
  budgetGroup: BudgetGroup | null;
  description: string;
  note: string;
  createdAt: string;
  updatedAt: string;
};

export type DailyTotal = { date: string; actualExpenseCents: number; note: string };

export type DayData = {
  date: string;
  transactions: Transaction[];
  detailExpenseCents: number;
  incomeCents: number;
  actualExpenseCents: number | null;
  dailyTotalNote: string;
  effectiveExpenseCents: number;
  unallocatedCents: number;
  monthExpenseCents: number;
  monthBudgetCents: number;
};

export type Budget = {
  month: string;
  livingBudgetCents: number;
  funBudgetCents: number;
  fixedBudgetCents: number;
  note: string;
};

export type AssetSnapshot = {
  id: string;
  date: string;
  totalAssetsCents: number;
  cashCents: number | null;
  wechatCents: number | null;
  alipayCents: number | null;
  bankCents: number | null;
  otherCents: number | null;
  note: string;
  createdAt: string;
  updatedAt: string;
};

export type Stats = {
  start: string;
  end: string;
  expenseCents: number;
  incomeCents: number;
  netCashflowCents: number;
  averageDailyExpenseCents: number;
  highestDay: { date: string; amountCents: number } | null;
  unallocatedCents: number;
  daily: Array<{ date: string; expenseCents: number; incomeCents: number }>;
  categories: Array<{ category: string; amountCents: number }>;
  budgetGroups: Record<BudgetGroup, number>;
  previous: { expenseCents: number; incomeCents: number; netCashflowCents: number };
  assets: Array<{ date: string; totalAssetsCents: number }>;
};

export type AiReview = {
  id: string;
  startDate: string;
  endDate: string;
  summary: string;
  model: string;
  sourceHash: string;
  createdAt: string;
  reused?: boolean;
};
