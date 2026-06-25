"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { api, clearToken, getToken, setToken, UserOut } from "@/lib/api";

interface AuthCtx {
  user: UserOut | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const Ctx = createContext<AuthCtx>({
  user: null,
  loading: true,
  login: async () => {},
  logout: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserOut | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setLoading(false);
      return;
    }
    api.me()
      .then((u) => setUser(u))
      .catch(() => clearToken())
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (loading) return;
    const isLogin = pathname === "/login";
    const isPublic = pathname === "/chat" || pathname?.startsWith("/chat/");
    if (!user && !isLogin && !isPublic) router.replace("/login");
    if (user && isLogin) router.replace("/dashboard");
  }, [loading, user, pathname, router]);

  const login = async (email: string, password: string) => {
    const t = await api.login(email, password);
    setToken(t.access_token);
    setUser({ email: t.email, role: t.role });
    router.replace("/dashboard");
  };

  const logout = () => {
    clearToken();
    setUser(null);
    router.replace("/login");
  };

  return <Ctx.Provider value={{ user, loading, login, logout }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
