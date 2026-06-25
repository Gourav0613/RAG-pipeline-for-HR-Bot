"use client";
import { useEffect, useState } from "react";
import Shell from "@/components/Shell";
import { api, DocumentMeta, SettingsOut } from "@/lib/api";
import { FileText, MessageSquareText, Cpu, ShieldCheck } from "lucide-react";
import Link from "next/link";

export default function DashboardPage() {
  const [docs, setDocs] = useState<DocumentMeta[]>([]);
  const [settings, setSettings] = useState<SettingsOut | null>(null);
  const [convCount, setConvCount] = useState(0);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [d, s, c] = await Promise.all([
          api.listDocs(),
          api.getSettings(),
          api.listConversations(),
        ]);
        setDocs(d.documents);
        setSettings(s);
        setConvCount(c.conversations.length);
      } catch (e: any) {
        setErr(e?.message || "Failed to load dashboard");
      }
    })();
  }, []);

  const totalChunks = docs.reduce((s, d) => s + d.chunks, 0);
  const provider = settings?.providers.find((p) => p.id === settings.active_provider);

  return (
    <Shell>
      <div className="p-4 sm:p-6 md:p-10 max-w-6xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6 sm:mb-8">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold">HR Admin Dashboard</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Overview of your HR knowledge base and chatbot configuration.
            </p>
          </div>
          <Link
            href="/chat"
            className="self-start sm:self-auto bg-brand-600 hover:bg-brand-700 text-white px-4 py-2 rounded-lg text-sm"
          >
            Open Chatbot →
          </Link>
        </div>

        {err && (
          <div className="mb-6 p-3 rounded-lg bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-200 text-sm">
            {err}
          </div>
        )}

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <StatCard icon={<FileText />} label="Documents" value={String(docs.length)} hint={`${totalChunks} chunks indexed`} />
          <StatCard icon={<MessageSquareText />} label="Conversations" value={String(convCount)} hint="across all employees" />
          <StatCard
            icon={<Cpu />}
            label="Active LLM"
            value={provider?.name || settings?.active_provider || "—"}
            hint={settings?.active_model || ""}
          />
          <StatCard
            icon={<ShieldCheck />}
            label="Anti-hallucination"
            value={`top-k ${settings?.default_top_k ?? "—"}`}
            hint={`temp ${settings?.default_temperature ?? "—"} • rerank ${settings?.rerank_enabled ? "on" : "off"}`}
          />
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <Panel title="Recent Documents">
            {docs.length === 0 ? (
              <Empty cta={{ href: "/documents", label: "Upload your first document" }}>
                No HR documents uploaded yet.
              </Empty>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                {docs.slice(0, 6).map((d) => (
                  <li key={d.id} className="py-2 flex items-center justify-between">
                    <div className="truncate">
                      <div className="text-sm font-medium truncate">{d.filename}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {(d.size_bytes / 1024).toFixed(1)} KB • {d.chunks} chunks
                      </div>
                    </div>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300">
                      {d.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Provider Status">
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {(settings?.providers ?? []).map((p) => (
                <li key={p.id} className="py-2 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-medium">{p.name}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {p.models.length} models
                    </div>
                  </div>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full ${
                      p.configured
                        ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {p.configured ? "configured" : "no key"}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </Shell>
  );
}

function StatCard({
  icon, label, value, hint,
}: { icon: React.ReactNode; label: string; value: string; hint?: string; }) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
      <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs uppercase tracking-wide">
        <span className="text-brand-600">{icon}</span>
        {label}
      </div>
      <div className="text-2xl font-semibold mt-2">{value}</div>
      {hint && <div className="text-xs text-slate-500 dark:text-slate-400">{hint}</div>}
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
      <h3 className="font-semibold mb-3">{title}</h3>
      {children}
    </div>
  );
}

function Empty({ children, cta }: { children: React.ReactNode; cta?: { href: string; label: string } }) {
  return (
    <div className="text-sm text-slate-500 dark:text-slate-400 py-4">
      {children}
      {cta && (
        <div className="mt-3">
          <Link href={cta.href} className="text-brand-600 hover:underline">
            {cta.label} →
          </Link>
        </div>
      )}
    </div>
  );
}
