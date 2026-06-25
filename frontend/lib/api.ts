// Empty string => same-origin relative requests (e.g. "/api/..."), so the
// frontend talks to whatever host/port served it. Set NEXT_PUBLIC_API_BASE
// only when running the frontend separately from the backend (e.g. `next dev`).
const BASE = process.env.NEXT_PUBLIC_API_BASE || "";
const TOKEN_KEY = "hr_chatbot_token";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(t: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(TOKEN_KEY, t);
}
export function clearToken() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(TOKEN_KEY);
}

type Json = Record<string, unknown> | unknown[] | null;

async function request<T>(
  path: string,
  opts: RequestInit = {},
  isFormData = false
): Promise<T> {
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(opts.headers as Record<string, string> | undefined),
  };
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, { ...opts, headers });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.detail) msg = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
    } catch {}
    if (res.status === 401) clearToken();
    throw new Error(msg);
  }
  const ct = res.headers.get("content-type") || "";
  if (ct.includes("application/json")) return res.json() as Promise<T>;
  return (await res.text()) as unknown as T;
}

// ---- Types ----
export interface UserOut { email: string; role: string; }
export interface TokenResponse { access_token: string; token_type: string; email: string; role: string; }
export interface DocumentMeta {
  id: string; filename: string; size_bytes: number; uploaded_at: string;
  chunks: number; status: string; error?: string | null;
}
export interface Citation {
  document_id: string; filename: string; chunk_index: number; text: string; score: number;
}
export interface TokenUsage { prompt_tokens: number; completion_tokens: number; total_tokens: number; }
export interface ChatResponse {
  conversation_id: string; answer: string; citations: Citation[];
  confidence: number; provider: string; model: string; usage: TokenUsage;
  estimated_cost_usd: number; grounded: boolean;
}
export interface ConversationMessage {
  role: "user" | "assistant"; content: string; timestamp: string;
  citations?: Citation[] | null;
}
export interface Conversation {
  id: string; title: string; created_at: string; updated_at: string;
  messages: ConversationMessage[];
}
export interface ProviderInfo { id: string; name: string; models: string[]; configured: boolean; }
export interface SettingsOut {
  providers: ProviderInfo[]; active_provider: string; active_model: string;
  default_temperature: number; default_top_k: number; rerank_enabled: boolean;
  chunk_size: number; chunk_overlap: number;
}

// ---- API ----
export const api = {
  // auth
  login: (email: string, password: string) =>
    request<TokenResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  me: () => request<UserOut>("/api/auth/me"),

  // documents
  listDocs: () => request<{ documents: DocumentMeta[] }>("/api/documents"),
  uploadDoc: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<{ document: DocumentMeta }>("/api/documents/upload", {
      method: "POST",
      body: fd,
    }, true);
  },
  deleteDoc: (id: string) =>
    request<{ ok: boolean; message: string }>(`/api/documents/${id}`, { method: "DELETE" }),
  reindex: () =>
    request<{ ok: boolean; message: string }>("/api/documents/reindex", { method: "POST" }),

  // chat
  chat: (body: {
    message: string;
    conversation_id?: string | null;
    provider?: string;
    model?: string;
    temperature?: number;
    top_k?: number;
    rerank?: boolean;
  }) =>
    request<ChatResponse>("/api/chat", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  listConversations: () =>
    request<{ conversations: Conversation[] }>("/api/chat/conversations"),
  getConversation: (id: string) =>
    request<Conversation>(`/api/chat/conversations/${id}`),
  deleteConversation: (id: string) =>
    request<{ ok: boolean; message: string }>(`/api/chat/conversations/${id}`, { method: "DELETE" }),
  exportConversationUrl: (id: string) =>
    `${BASE}/api/chat/conversations/${id}/export`,
  transcribeAudio: (audio: Blob, filename = "audio.webm") => {
    const fd = new FormData();
    fd.append("audio", audio, filename);
    return request<{ text: string }>("/api/chat/transcribe", { method: "POST", body: fd }, true);
  },

  // settings
  getSettings: () => request<SettingsOut>("/api/settings"),
  updateSettings: (patch: Partial<SettingsOut>) =>
    request<SettingsOut>("/api/settings", {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
};

export const API_BASE = BASE;
