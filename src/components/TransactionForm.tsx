import { useState } from "react";
import type { BudgetGroup, Transaction, TransactionType } from "../types";
import { budgetGroupLabels, expenseCategories, incomeCategories, yuanToCents } from "../lib/domain";

export type TransactionInput = Omit<Transaction, "id" | "createdAt" | "updatedAt">;

export function TransactionForm({ initial, date, onSave, onCancel, saving = false }: {
  initial?: TransactionInput;
  date: string;
  onSave: (value: TransactionInput) => Promise<void>;
  onCancel: () => void;
  saving?: boolean;
}) {
  const [type, setType] = useState<TransactionType>(initial?.type ?? "expense");
  const [amount, setAmount] = useState(initial ? (initial.amountCents / 100).toFixed(2) : "");
  const [formDate, setFormDate] = useState(initial?.date ?? date);
  const [category, setCategory] = useState(initial?.category ?? "food");
  const [budgetGroup, setBudgetGroup] = useState<BudgetGroup>(initial?.budgetGroup ?? "living");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [error, setError] = useState("");

  function changeType(next: TransactionType) {
    setType(next);
    if (next === "income") setCategory("allowance");
    else { setCategory("food"); setBudgetGroup("living"); }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const amountCents = yuanToCents(amount);
    if (!amountCents || amountCents <= 0) return setError("请输入正确的正数金额，最多两位小数");
    if (!description.trim()) return setError("请填写内容");
    setError("");
    await onSave({ date: formDate, type, amountCents, category, budgetGroup: type === "expense" ? budgetGroup : null, description: description.trim(), note });
  }

  const categories = type === "expense" ? expenseCategories : incomeCategories;
  return <form className="form-stack" onSubmit={submit}>
    <div className="segmented">
      <button type="button" className={type === "expense" ? "selected" : ""} onClick={() => changeType("expense")}>支出</button>
      <button type="button" className={type === "income" ? "selected" : ""} onClick={() => changeType("income")}>收入</button>
    </div>
    <div className="field-grid">
      <label><span>日期</span><input type="date" value={formDate} onChange={(event) => setFormDate(event.target.value)} required /></label>
      <label><span>金额（元）</span><input inputMode="decimal" placeholder="0.00" value={amount} onChange={(event) => setAmount(event.target.value)} required autoFocus /></label>
      <label><span>类别</span><select value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select></label>
      {type === "expense" && <label><span>预算归属</span><select value={budgetGroup} onChange={(event) => setBudgetGroup(event.target.value as BudgetGroup)}>{Object.entries(budgetGroupLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>}
    </div>
    <label><span>内容</span><input maxLength={200} placeholder="例如：午饭" value={description} onChange={(event) => setDescription(event.target.value)} /></label>
    <label><span>备注（可选）</span><textarea maxLength={3000} value={note} onChange={(event) => setNote(event.target.value)} /></label>
    {error && <p className="form-error">{error}</p>}
    <div className="form-actions"><button type="button" onClick={onCancel}>取消</button><button className="primary" disabled={saving}>{saving ? "保存中…" : "确认保存"}</button></div>
  </form>;
}
