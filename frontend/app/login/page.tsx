"use client";
import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { ShieldCheck, Loader2 } from "lucide-react";

export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState("admin@company.com");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setLoading(true);
    try {
      await login(email, password);
    } catch (e: any) {
      setErr(e?.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid md:grid-cols-2 bg-slate-50 dark:bg-slate-950">
      <div className="hidden md:flex flex-col justify-between p-12 bg-gradient-to-br from-brand-600 to-brand-800 text-white">
        <div className="flex items-center gap-2">
          <ShieldCheck />
          <span className="font-semibold">HR Assistant</span>
        </div>
        <div>
          <h1 className="text-4xl font-bold leading-tight mb-4">Grounded answers,<br />from your policies only.</h1>
          <p className="text-white/80 max-w-md">
            Employees ask. The assistant answers strictly from your uploaded HR
            documents — with sources, confidence, and zero hallucination.
          </p>
        </div>
        <div className="text-xs text-white/60">© {new Date().getFullYear()} Your Company</div>
      </div>

      <div className="flex items-center justify-center p-6">
        <form
          onSubmit={submit}
          className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl shadow-sm p-8 border border-slate-200 dark:border-slate-800"
        >
          <h2 className="text-2xl font-semibold mb-1">Sign in</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
            HR admin & employee access
          </p>

          <label className="block text-sm mb-2">Email</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full mb-4 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 outline-none focus:ring-2 focus:ring-brand-500"
          />

          <label className="block text-sm mb-2">Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="w-full mb-4 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 outline-none focus:ring-2 focus:ring-brand-500"
          />

          {err && (
            <div className="text-sm text-rose-600 dark:text-rose-400 mb-3">{err}</div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-brand-600 hover:bg-brand-700 text-white rounded-lg px-4 py-2 flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loading ? <Loader2 className="animate-spin" size={16} /> : null}
            Sign in
          </button>

          <p className="mt-6 text-xs text-slate-500 dark:text-slate-400">
            Default admin: <code>admin@company.com</code> (see <code>backend/.env</code>).
          </p>
        </form>
      </div>
    </div>
  );
}
