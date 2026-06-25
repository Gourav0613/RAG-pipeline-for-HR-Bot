"use client";
import { useEffect, useRef, useState } from "react";
import Shell from "@/components/Shell";
import { api, DocumentMeta } from "@/lib/api";
import { Trash2, UploadCloud, RefreshCw, Loader2, FileText } from "lucide-react";

export default function DocumentsPage() {
  const [docs, setDocs] = useState<DocumentMeta[]>([]);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const refresh = async () => {
    try {
      const r = await api.listDocs();
      setDocs(r.documents);
    } catch (e: any) {
      setErr(e?.message || "Failed to load");
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const onPick = () => inputRef.current?.click();

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setErr(null);
    setMsg(null);
    setUploading(true);
    try {
      const r = await api.uploadDoc(file);
      setMsg(`Uploaded "${r.document.filename}" — ${r.document.chunks} chunks indexed.`);
      await refresh();
    } catch (e: any) {
      setErr(e?.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const onDelete = async (id: string) => {
    if (!confirm("Delete this document and its embeddings?")) return;
    setBusy(true);
    setErr(null);
    try {
      await api.deleteDoc(id);
      await refresh();
    } catch (e: any) {
      setErr(e?.message || "Delete failed");
    } finally {
      setBusy(false);
    }
  };

  const onReindex = async () => {
    if (!confirm("Rebuild the vector index from files on disk? This may take a minute.")) return;
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const r = await api.reindex();
      setMsg(r.message);
      await refresh();
    } catch (e: any) {
      setErr(e?.message || "Reindex failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell>
      <div className="p-4 sm:p-6 md:p-10 max-w-5xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold">HR Documents</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Upload your leave, salary, attendance, benefits, and onboarding policies. They become
              the only source the chatbot answers from.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={onReindex}
              disabled={busy}
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw size={16} className={busy ? "animate-spin" : ""} /> Rebuild Index
            </button>
            <button
              onClick={onPick}
              disabled={uploading}
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 text-white px-3 py-2 rounded-lg text-sm disabled:opacity-60"
            >
              {uploading ? <Loader2 size={16} className="animate-spin" /> : <UploadCloud size={16} />}
              Upload Document
            </button>
            <input
              ref={inputRef}
              type="file"
              hidden
              accept=".pdf,.docx,.txt,.md"
              onChange={onFile}
            />
          </div>
        </div>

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

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {docs.length === 0 ? (
            <div className="p-10 text-center">
              <FileText className="mx-auto mb-3 text-slate-400" />
              <div className="text-sm text-slate-500 dark:text-slate-400">
                No documents yet. Upload PDF, DOCX, or TXT files.
              </div>
            </div>
          ) : (
            <>
              {/* Desktop / tablet: table */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-sm min-w-[640px]">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="text-left px-4 py-2 font-medium">File</th>
                      <th className="text-left px-4 py-2 font-medium">Size</th>
                      <th className="text-left px-4 py-2 font-medium">Chunks</th>
                      <th className="text-left px-4 py-2 font-medium">Uploaded</th>
                      <th className="text-left px-4 py-2 font-medium">Status</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {docs.map((d) => (
                      <tr key={d.id} className="border-t border-slate-200 dark:border-slate-800">
                        <td className="px-4 py-2 font-medium truncate max-w-xs">{d.filename}</td>
                        <td className="px-4 py-2 whitespace-nowrap">{(d.size_bytes / 1024).toFixed(1)} KB</td>
                        <td className="px-4 py-2">{d.chunks}</td>
                        <td className="px-4 py-2 whitespace-nowrap text-slate-500 dark:text-slate-400">
                          {new Date(d.uploaded_at).toLocaleString()}
                        </td>
                        <td className="px-4 py-2">
                          <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300">
                            {d.status}
                          </span>
                        </td>
                        <td className="px-4 py-2 text-right">
                          <button
                            onClick={() => onDelete(d.id)}
                            disabled={busy}
                            className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/30 rounded"
                            title="Delete"
                            aria-label="Delete document"
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile: stacked cards */}
              <ul className="sm:hidden divide-y divide-slate-200 dark:divide-slate-800">
                {docs.map((d) => (
                  <li key={d.id} className="p-4 flex items-start gap-3">
                    <FileText size={20} className="text-slate-400 mt-0.5 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="font-medium truncate">{d.filename}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                        <span>{(d.size_bytes / 1024).toFixed(1)} KB</span>
                        <span>{d.chunks} chunks</span>
                        <span>{new Date(d.uploaded_at).toLocaleDateString()}</span>
                      </div>
                      <span className="inline-block mt-2 text-xs px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300">
                        {d.status}
                      </span>
                    </div>
                    <button
                      onClick={() => onDelete(d.id)}
                      disabled={busy}
                      className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/30 rounded shrink-0"
                      aria-label="Delete document"
                    >
                      <Trash2 size={18} />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </Shell>
  );
}
