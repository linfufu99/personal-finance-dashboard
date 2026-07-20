import { ChevronDown, Edit3, Plus, Trash2, WalletCards } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { Modal } from "../components/Modal";
import { formatMoney, localDate, yuanToCents } from "../lib/domain";
import type { AssetSnapshot } from "../types";

type AssetInput = Omit<AssetSnapshot, "id" | "createdAt" | "updatedAt">;

export function AssetPage({ notify }: { notify: (message: string) => void }) {
  const [assets, setAssets] = useState<AssetSnapshot[]>([]);
  const [editing, setEditing] = useState<AssetSnapshot | null | "new">(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try { setAssets((await api.getAssets()).assets); }
    catch (error) { notify(error instanceof Error ? error.message : "资产加载失败"); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  async function save(value: AssetInput) {
    try {
      if (editing && editing !== "new") await api.updateAsset(editing.id, value);
      else await api.createAsset(value);
      notify(editing === "new" ? "资产快照已添加" : "资产快照已更新"); setEditing(null); await load();
    } catch (error) { notify(error instanceof Error ? error.message : "保存失败"); }
  }

  async function remove(asset: AssetSnapshot) {
    if (!window.confirm(`确定删除 ${asset.date} 的资产快照吗？`)) return;
    try { await api.deleteAsset(asset.id); notify("资产快照已删除"); await load(); }
    catch (error) { notify(error instanceof Error ? error.message : "删除失败"); }
  }

  const latest = assets[0];
  const previous = assets[1];
  return <div className="page asset-page">
    <div className="page-heading compact-heading"><div><span className="eyebrow">ASSETS</span><h1>偶尔看看资产变化</h1><p>每周或每月记一次就够了，不需要每天填写。</p></div><button className="primary" onClick={() => setEditing("new")}><Plus size={18} />新增快照</button></div>
    {latest && <section className="asset-hero"><div><span>最近一次 · {latest.date}</span><strong>{formatMoney(latest.totalAssetsCents)}</strong><small>{previous ? `较上次 ${latest.totalAssetsCents >= previous.totalAssetsCents ? "+" : ""}${formatMoney(latest.totalAssetsCents - previous.totalAssetsCents)}` : "这是第一份资产快照"}</small></div><WalletCards size={52} /></section>}
    <section className="panel"><div className="panel-heading"><div><span className="eyebrow">HISTORY</span><h2>资产快照</h2></div></div>{loading ? <p className="loading">正在加载…</p> : !assets.length ? <div className="empty-state"><WalletCards size={38} /><p>还没有资产快照。第一次只填总资产即可。</p></div> : <div className="asset-list">{assets.map((asset, index) => <article key={asset.id}><div><strong>{asset.date}</strong><span>{asset.note || "无备注"}</span></div><div><strong>{formatMoney(asset.totalAssetsCents)}</strong>{assets[index + 1] && <span>{formatMoney(asset.totalAssetsCents - assets[index + 1].totalAssetsCents)}</span>}</div><button className="icon-button" onClick={() => setEditing(asset)}><Edit3 size={17} /></button><button className="icon-button danger" onClick={() => remove(asset)}><Trash2 size={17} /></button></article>)}</div>}</section>
    {editing && <Modal title={editing === "new" ? "新增资产快照" : "编辑资产快照"} onClose={() => setEditing(null)}><AssetForm initial={editing === "new" ? undefined : editing} onSave={save} onCancel={() => setEditing(null)} /></Modal>}
  </div>;
}

function AssetForm({ initial, onSave, onCancel }: { initial?: AssetSnapshot; onSave: (value: AssetInput) => Promise<void>; onCancel: () => void }) {
  const [date, setDate] = useState(initial?.date ?? localDate());
  const [total, setTotal] = useState(initial ? (initial.totalAssetsCents / 100).toFixed(2) : "");
  const [detailsOpen, setDetailsOpen] = useState(Boolean(initial && [initial.cashCents, initial.wechatCents, initial.alipayCents, initial.bankCents, initial.otherCents].some((value) => value != null)));
  const [details, setDetails] = useState({
    cash: initial?.cashCents == null ? "" : (initial.cashCents / 100).toFixed(2),
    wechat: initial?.wechatCents == null ? "" : (initial.wechatCents / 100).toFixed(2),
    alipay: initial?.alipayCents == null ? "" : (initial.alipayCents / 100).toFixed(2),
    bank: initial?.bankCents == null ? "" : (initial.bankCents / 100).toFixed(2),
    other: initial?.otherCents == null ? "" : (initial.otherCents / 100).toFixed(2),
  });
  const [note, setNote] = useState(initial?.note ?? "");
  const parsed = useMemo(() => Object.fromEntries(Object.entries(details).map(([key, value]) => [key, value === "" ? null : yuanToCents(value)])) as Record<keyof typeof details, number | null>, [details]);
  const detailInvalid = Object.values(parsed).some((value, index) => Object.values(details)[index] !== "" && value == null);
  const detailSum = Object.values(parsed).reduce<number>((sum, value) => sum + (value ?? 0), 0);
  const totalCents = yuanToCents(total);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (totalCents == null || detailInvalid) return;
    await onSave({ date, totalAssetsCents: totalCents, cashCents: parsed.cash, wechatCents: parsed.wechat, alipayCents: parsed.alipay, bankCents: parsed.bank, otherCents: parsed.other, note });
  }
  return <form className="form-stack" onSubmit={submit}><div className="field-grid"><label><span>日期</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label><label><span>总资产（元）</span><input inputMode="decimal" value={total} onChange={(event) => setTotal(event.target.value)} autoFocus /></label></div><button className="disclosure" type="button" onClick={() => setDetailsOpen((value) => !value)}><ChevronDown size={18} className={detailsOpen ? "rotated" : ""} />展开账户明细</button>{detailsOpen && <div className="field-grid asset-details">{([['cash','现金'],['wechat','微信'],['alipay','支付宝'],['bank','银行卡'],['other','其他']] as const).map(([key, label]) => <label key={key}><span>{label}</span><input inputMode="decimal" value={details[key]} onChange={(event) => setDetails((current) => ({ ...current, [key]: event.target.value }))} /></label>)}</div>}{detailsOpen && <p className={totalCents != null && detailSum !== totalCents ? "notice" : "muted"}>明细合计 {formatMoney(detailSum)}{totalCents != null ? `，与总资产相差 ${formatMoney(totalCents - detailSum)}` : ""}。允许不一致，但会保留差额提示。</p>}<label><span>备注（可选）</span><textarea value={note} onChange={(event) => setNote(event.target.value)} /></label>{(totalCents == null || detailInvalid) && <p className="form-error">请检查金额格式</p>}<div className="form-actions"><button type="button" onClick={onCancel}>取消</button><button className="primary">保存快照</button></div></form>;
}
