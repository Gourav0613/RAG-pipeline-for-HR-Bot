"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";

export default function Home() {
  const router = useRouter();
  const { user, loading } = useAuth();
  useEffect(() => {
    if (loading) return;
    router.replace(user ? "/dashboard" : "/chat");
  }, [user, loading, router]);

  return (
    <div className="min-h-screen flex items-center justify-center text-slate-500">
      Loading…
    </div>
  );
}
