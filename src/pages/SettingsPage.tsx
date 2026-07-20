import { KeyRound, LockKeyhole, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api";

export function SettingsPage({ notify }: { notify: (message: string) => void }) {
  const [configured, setConfigured] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    try { const status = await api.getDeepSeekStatus(); setConfigured(status.configured); setUpdatedAt(status.updatedAt); }
    catch (error) { notify(error instanceof Error ? error.message : "设置加载失败"); }
  }
  useEffect(() => { void load(); }, []);

  async function save() {
    if (!apiKey.trim()) return notify("请输入 DeepSeek API Key");
    setSaving(true);
    try { await api.saveDeepSeekKey(apiKey); setApiKey(""); notify("API Key 已验证并加密保存"); await load(); }
    catch (error) { notify(error instanceof Error ? error.message : "保存失败"); }
    finally { setSaving(false); }
  }
  async function remove() {
    if (!window.confirm("确定删除已保存的 DeepSeek API Key 吗？")) return;
    try { await api.deleteDeepSeekKey(); notify("API Key 已删除"); await load(); }
    catch (error) { notify(error instanceof Error ? error.message : "删除失败"); }
  }
  return <div className="page settings-page"><div className="page-heading"><span className="eyebrow">SETTINGS</span><h1>隐私与 AI 设置</h1><p>原始数据始终由你控制，AI 功能完全手动触发。</p></div><section className="panel key-panel"><div className="setting-icon"><KeyRound size={26} /></div><div><span className="eyebrow">DEEPSEEK</span><h2>{configured ? "API Key 已配置" : "尚未配置 API Key"}</h2><p>{configured ? `密文最后更新：${updatedAt}` : "普通记账功能不需要 API Key。只有生成消费复盘时才需要。"}</p></div><label><span>DeepSeek API Key</span><input type="password" autoComplete="off" placeholder="sk-…" value={apiKey} onChange={(event) => setApiKey(event.target.value)} /></label><div className="action-row"><button className="primary" onClick={save} disabled={saving}>{saving ? "验证中…" : configured ? "验证并替换" : "验证并保存"}</button>{configured && <button className="danger-text" onClick={remove}><Trash2 size={17} />删除已保存 Key</button>}</div></section><section className="security-grid"><article className="panel"><LockKeyhole size={25} /><h3>后端加密</h3><p>Key 经后端验证后使用 AES-GCM 加密，主密钥只放在 Cloudflare secret 或本地 `.dev.vars`。</p></article><article className="panel"><LockKeyhole size={25} /><h3>登录保护</h3><p>本地开发使用固定数据命名空间；正式部署必须启用 Cloudflare Access，并只允许你的账号访问。</p></article><article className="panel"><LockKeyhole size={25} /><h3>安全导出</h3><p>Markdown 和 JSON 导出只包含财务原始数据与可选复盘，不包含 Key 的明文或密文。</p></article></section><section className="panel app-note"><h2>像 App 一样使用</h2><p>当前界面已针对手机底栏和安全区域优化，并提供 Web App manifest。部署后可以从手机浏览器“添加到主屏幕”。微信小程序或原生 App 暂不纳入第一版。</p></section></div>;
}
