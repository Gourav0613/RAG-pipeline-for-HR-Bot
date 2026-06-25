"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "./AuthProvider";
import { useTheme } from "./ThemeProvider";
import {
  LayoutDashboard,
  MessageSquareText,
  FileUp,
  Settings as SettingsIcon,
  LogOut,
  LogIn,
  Moon,
  Sun,
  ShieldCheck,
  Menu,
  X,
} from "lucide-react";

const PUBLIC_NAV = [
  { href: "/chat", label: "Chatbot", icon: MessageSquareText },
];
const ADMIN_NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/chat", label: "Chatbot", icon: MessageSquareText },
  { href: "/documents", label: "Documents", icon: FileUp },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const nav = user ? ADMIN_NAV : PUBLIC_NAV;

  // Close the drawer on route change.
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Lock body scroll while drawer is open.
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  return (
    <div className="min-h-screen md:flex">
      {/* Mobile top bar */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-3 h-14 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <button
          onClick={() => setMobileOpen(true)}
          aria-label="Open menu"
          className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <Menu size={20} />
        </button>
        <div className="flex items-center gap-2 font-semibold">
          <ShieldCheck size={18} className="text-brand-600" />
          HR Assistant
        </div>
        <button
          onClick={toggle}
          aria-label="Toggle theme"
          className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </header>

      {/* Desktop sidebar */}
      <aside className="hidden md:flex md:w-64 md:min-h-screen md:flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <SidebarBody
          nav={nav}
          pathname={pathname}
          user={user}
          theme={theme}
          toggle={toggle}
          logout={logout}
        />
      </aside>

      {/* Mobile drawer */}
      <div
        className={`md:hidden fixed inset-0 z-40 transition ${
          mobileOpen ? "pointer-events-auto" : "pointer-events-none"
        }`}
        aria-hidden={!mobileOpen}
      >
        <div
          className={`absolute inset-0 bg-black/40 transition-opacity ${
            mobileOpen ? "opacity-100" : "opacity-0"
          }`}
          onClick={() => setMobileOpen(false)}
        />
        <aside
          className={`absolute left-0 top-0 h-full w-72 max-w-[85vw] flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shadow-xl transition-transform ${
            mobileOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2 font-semibold">
              <ShieldCheck className="text-brand-600" />
              HR Assistant
            </div>
            <button
              onClick={() => setMobileOpen(false)}
              aria-label="Close menu"
              className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X size={18} />
            </button>
          </div>
          <SidebarBody
            nav={nav}
            pathname={pathname}
            user={user}
            theme={theme}
            toggle={toggle}
            logout={logout}
            hideBrand
          />
        </aside>
      </div>

      <main className="flex-1 min-w-0 min-h-screen">{children}</main>
    </div>
  );
}

function SidebarBody({
  nav,
  pathname,
  user,
  theme,
  toggle,
  logout,
  hideBrand,
}: {
  nav: { href: string; label: string; icon: any }[];
  pathname: string | null;
  user: { email: string; role: string } | null;
  theme: "light" | "dark";
  toggle: () => void;
  logout: () => void;
  hideBrand?: boolean;
}) {
  return (
    <>
      {!hideBrand && (
        <div className="p-5 flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
          <ShieldCheck className="text-brand-600" />
          <div>
            <div className="font-semibold leading-tight">HR Assistant</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Grounded AI HR Bot</div>
          </div>
        </div>
      )}

      <nav className="flex flex-col gap-1 p-3 flex-1 overflow-y-auto">
        {nav.map(({ href, label, icon: Icon }) => {
          const active = pathname?.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition
                ${active
                  ? "bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-200"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}
            >
              <Icon size={18} />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
        <button
          onClick={toggle}
          className="hidden md:inline-flex p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          title="Toggle theme"
          aria-label="Toggle theme"
        >
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        {user ? (
          <>
            <div className="flex-1 text-xs min-w-0">
              <div className="font-medium truncate">{user.email}</div>
              <div className="text-slate-500 dark:text-slate-400">{user.role}</div>
            </div>
            <button
              onClick={logout}
              className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-rose-500"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut size={18} />
            </button>
          </>
        ) : (
          <Link
            href="/login"
            className="flex-1 flex items-center justify-center gap-2 text-sm bg-brand-600 hover:bg-brand-700 text-white rounded-lg px-3 py-2"
            title="Admin sign in"
          >
            <LogIn size={14} /> Admin sign in
          </Link>
        )}
      </div>
    </>
  );
}
