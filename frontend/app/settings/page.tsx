"use client";
import { useEffect, useMemo, useState } from "react";
import Shell from "@/components/Shell";
import { api, ProviderInfo, SettingsOut } from "@/lib/api";
import { Loader2, Save } from "lucide-react";

export default function SettingsPage() {
  const [s, setS] = useState<SettingsOut | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // local form state
  const [provider, setProvider] = useState("");
  const [model, setModel] = useState("");
  const [temp, setTemp] = useState(0.1);
  const [topK, setTopK] = useState(5);
  const [rerank, setRerank] = useState(true);

  useEffect(() => {
    api.getSettings()
      .then((r) => {
        setS(r);
        setProvider(r.active_provider);
        setModel(r.active_model);
        setTemp(r.default_temperature);
        setTopK(r.default_top_k);
        setRerank(r.rerank_enabled);
      })
      .catch((e) => setErr(e?.message || "Failed to load settings"));
  }, []);

  const currentProvider: ProviderInfo | undefined = useMemo(
    () => s?.providers.find((p) => p.id === provider),
    [s, provider]
  );

  // When provider changes, snap model to a valid one.
  useEffect(() => {
    if (!currentProvider) return;
    if (!currentProvider.models.includes(model)) {
      setModel(currentProvider.models[0] || "");
    }
  }, [currentProvider, model]);

  const onSave = async () => {
    setSaving(true);
    setErr(null);
    setMsg(null);
    try {
      const r = await api.updateSettings({
        active_provider: provider,
        active_model: model,
        default_temperature: temp,
        default_top_k: topK,
        rerank_enabled: rerank,
      } as any);
      setS(r);
      setMsg("Settings saved.");
    } catch (e: any) {
      setErr(e?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  if (!s) {
    return (
      <Shell>
        <div className="p-10 text-slate-500">Loading settings…</div>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="p-4 sm:p-6 md:p-10 max-w-3xl mx-auto">
        <h1 className="text-xl sm:text-2xl font-semibold mb-1">Settings</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
          Choose the active LLM, retrieval, and anti-hallucination behavior.
        </p>

        {err && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-200 text-sm">
            {err}
          </div>
        )}
        {msg && (
          <div className="mb-4 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-200 text-sm">
            {msg}
          </div>
        )}

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
          <Field label="LLM Provider">
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {s.providers.map((p) => (
                <option key={p.id} value={p.id} disabled={!p.configured}>
                  {p.name} {p.configured ? "" : "— no API key"}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Model">
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {(currentProvider?.models ?? []).map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </Field>

          <Field label={`Temperature: ${temp.toFixed(2)}`} hint="Lower = more grounded. Recommended ≤ 0.2.">
            <input
              type="range"
              min={0} max={1} step={0.05}
              value={temp}
              onChange={(e) => setTemp(parseFloat(e.target.value))}
              className="w-full"
            />
          </Field>

          <Field label={`Top-k retrieval: ${topK}`} hint="Number of policy chunks to retrieve per question.">
            <input
              type="range"
              min={1} max={15} step={1}
              value={topK}
              onChange={(e) => setTopK(parseInt(e.target.value))}
              className="w-full"
            />
          </Field>

          <Field label="Reranking" hint="Improves chunk ordering with a lightweight lexical rerank.">
            <label className="inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={rerank}
                onChange={(e) => setRerank(e.target.checked)}
              />
              Enable reranker
            </label>
          </Field>

          <div className="pt-2">
            <button
              onClick={onSave}
              disabled={saving}
              className="flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-white px-4 py-2 rounded-lg text-sm disabled:opacity-60"
            >
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
              Save changes
            </button>
          </div>
        </div>

        <div className="mt-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="font-semibold mb-2">Chunking</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Chunk size <b>{s.chunk_size}</b> chars with <b>{s.chunk_overlap}</b> overlap.
            Configure via <code>backend/.env</code> and click <b>Rebuild Index</b> on the Documents page.
          </p>
        </div>
      </div>
    </Shell>
  );
}

function Field({
  label, hint, children,
}: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-sm font-medium mb-1">{label}</label>
      {children}
      {hint && <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">{hint}</div>}
    </div>
  );
}
