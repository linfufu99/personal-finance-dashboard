import type { AiReview, AssetSnapshot, Budget, DayData, Stats, Transaction } from "./types";

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...options,
    headers: { ...(options?.body ? { "Content-Type": "application/json" } : {}), ...(options?.headers ?? {}) },
  });
  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await response.json() as T & { error?: string } : null;
  if (!response.ok) throw new Error(data && typeof data.error === "string" ? data.error : `输入或请求不正确（${response.status}）`);
  return data as T;
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });
const query = (params: Record<string, string>) => new URLSearchParams(params).toString();

export const api = {
  getDay: (date: string) => request<DayData>(`/api/day?${query({ date })}`),
  createTransaction: (body: Omit<Transaction, "id" | "createdAt" | "updatedAt">) =>
    request<{ transaction: Transaction }>("/api/transactions", json("POST", body)),
  updateTransaction: (id: string, body: Omit<Transaction, "id" | "createdAt" | "updatedAt">) =>
    request<{ transaction: Transaction }>(`/api/transactions/${encodeURIComponent(id)}`, json("PUT", body)),
  deleteTransaction: (id: string) => request<{ ok: true }>(`/api/transactions/${encodeURIComponent(id)}`, { method: "DELETE" }),
  saveDailyTotal: (body: { date: string; actualExpenseCents: number; note: string }) => request<{ ok: true }>("/api/daily-total", json("PUT", body)),
  deleteDailyTotal: (date: string) => request<{ ok: true }>(`/api/daily-total?${query({ date })}`, { method: "DELETE" }),
  getBudget: (month: string) => request<{ budget: Budget }>(`/api/budgets?${query({ month })}`),
  saveBudget: (body: Budget) => request<{ ok: true }>("/api/budgets", json("PUT", body)),
  getStats: (start: string, end: string) => request<Stats>(`/api/stats?${query({ start, end })}`),
  getAssets: () => request<{ assets: AssetSnapshot[] }>("/api/assets"),
  createAsset: (body: Omit<AssetSnapshot, "id" | "createdAt" | "updatedAt">) => request<{ asset: AssetSnapshot }>("/api/assets", json("POST", body)),
  updateAsset: (id: string, body: Omit<AssetSnapshot, "id" | "createdAt" | "updatedAt">) => request<{ asset: AssetSnapshot }>(`/api/assets/${encodeURIComponent(id)}`, json("PUT", body)),
  deleteAsset: (id: string) => request<{ ok: true }>(`/api/assets/${encodeURIComponent(id)}`, { method: "DELETE" }),
  getDeepSeekStatus: () => request<{ configured: boolean; updatedAt: string | null }>("/api/settings/deepseek"),
  saveDeepSeekKey: (apiKey: string) => request<{ ok: true }>("/api/settings/deepseek", json("PUT", { apiKey })),
  deleteDeepSeekKey: () => request<{ ok: true }>("/api/settings/deepseek", { method: "DELETE" }),
  getReviews: () => request<{ reviews: AiReview[] }>("/api/ai/reviews"),
  createReview: (start: string, end: string, force = false) => request<{ review: AiReview }>("/api/ai/review", json("POST", { start, end, force })),
};
