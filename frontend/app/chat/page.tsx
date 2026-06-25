"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Shell from "@/components/Shell";
import {
  api,
  getToken,
  ChatResponse,
  Citation,
  Conversation,
  ConversationMessage,
  SettingsOut,
} from "@/lib/api";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Send,
  Loader2,
  Trash2,
  Plus,
  Download,
  BookOpen,
  ShieldCheck,
  ChevronRight,
  Bot,
  User as UserIcon,
  History,
  X,
  Mic,
  MicOff,
  Copy,
  Check,
  Search,
} from "lucide-react";

type Msg = ConversationMessage & {
  confidence?: number;
  provider?: string;
  model?: string;
  usage?: any;
  cost?: number;
  grounded?: boolean;
};

function useToast() {
  const [toast, setToast] = useState<{ text: string; id: number } | null>(null);
  const show = useCallback((text: string) => {
    const id = Date.now();
    setToast({ text, id });
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 2000);
  }, []);
  return { toast, show };
}

export default function ChatPage() {
  const isLoggedIn = !!getToken();
  const [convs, setConvs] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [settings, setSettings] = useState<SettingsOut | null>(null);
  const [openCitations, setOpenCitations] = useState<Citation[] | null>(null);
  const [convDrawer, setConvDrawer] = useState(false);
  const [convSearch, setConvSearch] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const { toast, show: showToast } = useToast();

  const MAX_CHARS = 4000;

  const refreshConversations = useCallback(async () => {
    if (!getToken()) return;
    const r = await api.listConversations();
    setConvs(r.conversations);
  }, []);

  useEffect(() => {
    if (!isLoggedIn) return; // guests skip settings & history fetch
    (async () => {
      try {
        const s = await api.getSettings();
        setSettings(s);
        await refreshConversations();
      } catch {
        // silently ignore — guest or expired token
      }
    })();
  }, [isLoggedIn, refreshConversations]);

  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }
    api
      .getConversation(activeId)
      .then((c) => setMessages(c.messages as Msg[]))
      .catch((e) => setErr(e?.message || "Failed to load conversation"));
  }, [activeId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, sending]);

  // Auto-resize textarea
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 160)}px`;
  }, [input]);

  const onNew = useCallback(() => {
    setActiveId(null);
    setMessages([]);
    setInput("");
    setErr(null);
    setConvDrawer(false);
  }, []);

  const onDeleteConv = async (id: string) => {
    if (!confirm("Delete this conversation?")) return;
    await api.deleteConversation(id);
    if (id === activeId) onNew();
    await refreshConversations();
  };

  const send = useCallback(
    async (text?: string) => {
      const q = (text ?? input).trim();
      if (!q || sending) return;
      setSending(true);
      setErr(null);
      const userMsg: Msg = { role: "user", content: q, timestamp: new Date().toISOString() };
      setMessages((m) => [...m, userMsg]);
      if (!text) setInput("");
      try {
        const r: ChatResponse = await api.chat({
          message: q,
          conversation_id: activeId || undefined,
        });
        const botMsg: Msg = {
          role: "assistant",
          content: r.answer,
          timestamp: new Date().toISOString(),
          citations: r.citations,
          confidence: r.confidence,
          provider: r.provider,
          model: r.model,
          usage: r.usage,
          cost: r.estimated_cost_usd,
          grounded: r.grounded,
        };
        setMessages((m) => [...m, botMsg]);
        if (!activeId) setActiveId(r.conversation_id);
        refreshConversations();
      } catch (e: any) {
        setErr(e?.message || "Chat failed");
        setMessages((m) => [
          ...m,
          {
            role: "assistant",
            content: `**Error:** ${e?.message || "request failed"}`,
            timestamp: new Date().toISOString(),
          } as Msg,
        ]);
      } finally {
        setSending(false);
      }
    },
    [input, sending, activeId, refreshConversations]
  );

  const onExport = () => {
    if (!activeId) return;
    window.open(api.exportConversationUrl(activeId), "_blank");
  };

  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  // ── Voice: Web Speech API ──────────────────────────────────────────────────
  const startWebSpeech = useCallback(() => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return false;
    const rec = new SR();
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = "en-US";
    let final = "";
    rec.onresult = (ev: any) => {
      let interim = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        if (ev.results[i].isFinal) final += ev.results[i][0].transcript;
        else interim += ev.results[i][0].transcript;
      }
      setInput(final || interim);
    };
    rec.onend = () => { setIsListening(false); recognitionRef.current = null; };
    rec.onerror = () => { setIsListening(false); recognitionRef.current = null; };
    recognitionRef.current = rec;
    rec.start();
    setIsListening(true);
    return true;
  }, []);

  // ── Voice: MediaRecorder → Whisper fallback ───────────────────────────────
  const startWhisperRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      audioChunksRef.current = [];
      mr.ondataavailable = (e) => { if (e.data.size > 0) audioChunksRef.current.push(e.data); };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        setIsRecording(false);
        setTranscribing(true);
        try {
          const result = await api.transcribeAudio(blob);
          setInput(result.text);
        } catch (e: any) {
          setErr(`Transcription failed: ${e.message}`);
        } finally {
          setTranscribing(false);
        }
      };
      mediaRecorderRef.current = mr;
      mr.start();
      setIsRecording(true);
    } catch {
      setErr("Microphone access denied. Please allow microphone permission.");
    }
  }, []);

  const toggleVoice = useCallback(() => {
    if (isListening) { recognitionRef.current?.stop(); setIsListening(false); return; }
    if (isRecording) { mediaRecorderRef.current?.stop(); return; }

    // Mobile browsers block mic on plain HTTP (non-localhost)
    const isSecure =
      location.protocol === "https:" ||
      location.hostname === "localhost" ||
      location.hostname === "127.0.0.1";

    if (!isSecure) {
      setErr(
        "Voice input requires HTTPS. Open the app at https://" +
        location.hostname +
        ":8000 on your mobile and accept the security warning on first visit."
      );
      return;
    }

    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SR) startWebSpeech();
    else startWhisperRecording();
  }, [isListening, isRecording, startWebSpeech, startWhisperRecording]);

  const copyText = useCallback(
    async (text: string) => {
      try { await navigator.clipboard.writeText(text); showToast("Copied!"); }
      catch { showToast("Copy failed"); }
    },
    [showToast]
  );

  const filteredConvs = useMemo(
    () => convs.filter((c) => c.title.toLowerCase().includes(convSearch.toLowerCase())),
    [convs, convSearch]
  );

  const providerLabel = useMemo(() => {
    const p = settings?.providers.find((x) => x.id === settings?.active_provider);
    return p ? `${p.name} · ${settings?.active_model}` : settings?.active_provider;
  }, [settings]);

  const isVoiceActive = isListening || isRecording;

  // ── Sidebar conversation list ─────────────────────────────────────────────
  const convList = (
    <>
      <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2">
        <button
          onClick={onNew}
          className="w-full flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 text-white rounded-lg py-2 text-sm transition-colors"
        >
          <Plus size={16} /> New Chat
        </button>
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            value={convSearch}
            onChange={(e) => setConvSearch(e.target.value)}
            placeholder="Search chats…"
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-slate-100 dark:bg-slate-800 outline-none focus:ring-1 ring-brand-500"
          />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {filteredConvs.map((c) => (
          <div
            key={c.id}
            className={`group flex items-center justify-between rounded-lg px-2 py-2 cursor-pointer text-sm transition-colors
              ${c.id === activeId
                ? "bg-brand-50 dark:bg-brand-900/30 text-brand-700 dark:text-brand-200"
                : "hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            onClick={() => { setActiveId(c.id); setConvDrawer(false); }}
          >
            <div className="truncate flex-1 min-w-0">
              <div className="truncate font-medium text-[13px]">{c.title}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {new Date(c.updated_at).toLocaleString(undefined, {
                  month: "short", day: "numeric",
                  hour: "2-digit", minute: "2-digit",
                })}
              </div>
            </div>
            <button
              onClick={(e) => { e.stopPropagation(); onDeleteConv(c.id); }}
              className="md:opacity-0 md:group-hover:opacity-100 p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/30 rounded ml-1 shrink-0 transition-opacity"
              aria-label="Delete"
            >
              <Trash2 size={13} />
            </button>
          </div>
        ))}
        {filteredConvs.length === 0 && (
          <div className="text-xs text-slate-400 px-2 py-4 text-center">
            {convSearch ? "No matching chats" : "No conversations yet"}
          </div>
        )}
      </div>
    </>
  );

  return (
    <Shell>
      <div className="flex h-[calc(100vh-3.5rem)] md:h-screen relative">

        {/* Toast notification */}
        {toast && (
          <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 bg-slate-800 dark:bg-slate-700 text-white text-xs px-3 py-2 rounded-lg shadow-lg pointer-events-none animate-fade-in">
            {toast.text}
          </div>
        )}

        {/* Desktop sidebar — logged-in users only */}
        {isLoggedIn && (
          <div className="w-72 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hidden lg:flex flex-col">
            {convList}
          </div>
        )}

        {/* Mobile drawer — logged-in users only */}
        {isLoggedIn && (
          <div
            className={`lg:hidden fixed inset-0 z-30 ${convDrawer ? "pointer-events-auto" : "pointer-events-none"}`}
            aria-hidden={!convDrawer}
          >
            <div
              className={`absolute inset-0 bg-black/40 transition-opacity ${convDrawer ? "opacity-100" : "opacity-0"}`}
              onClick={() => setConvDrawer(false)}
            />
            <aside
              className={`absolute left-0 top-0 h-full w-80 max-w-[85vw] flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shadow-xl transition-transform ${convDrawer ? "translate-x-0" : "-translate-x-full"}`}
            >
              <div className="p-3 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
                <span className="flex items-center gap-2 font-semibold text-sm"><History size={15} /> Conversations</span>
                <button onClick={() => setConvDrawer(false)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X size={15} />
                </button>
              </div>
              {convList}
            </aside>
          </div>
        )}

        {/* Main chat */}
        <div className="flex-1 flex flex-col min-w-0">

          {/* Header */}
          <div className="border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 py-3 flex items-center justify-between gap-2 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm sticky top-0 z-10">
            <div className="flex items-center gap-2 min-w-0">
              {isLoggedIn && (
                <button
                  onClick={() => setConvDrawer(true)}
                  className="lg:hidden p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                >
                  <History size={18} />
                </button>
              )}
              <div className="h-8 w-8 rounded-lg bg-brand-100 dark:bg-brand-900/50 text-brand-700 dark:text-brand-300 items-center justify-center hidden sm:flex shrink-0">
                <Bot size={18} />
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-sm leading-tight truncate">HR Policy Assistant</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                  <ShieldCheck size={11} className="text-emerald-500 shrink-0" />
                  <span className="truncate">Grounded · {providerLabel || "—"}</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!isLoggedIn && (
                <a
                  href="/login"
                  className="text-xs px-3 py-1.5 border border-brand-300 dark:border-brand-700 text-brand-700 dark:text-brand-300 rounded-lg hover:bg-brand-50 dark:hover:bg-brand-900/30 transition-colors"
                >
                  Login to save history
                </a>
              )}
              {isLoggedIn && activeId && (
                <button
                  onClick={onExport}
                  className="flex items-center gap-1.5 text-xs px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <Download size={13} /><span className="hidden sm:inline">Export</span>
                </button>
              )}
            </div>
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 sm:py-6">
            <div className="max-w-3xl mx-auto space-y-5">
              {messages.length === 0 && !sending && <Welcome onSample={send} />}

              {messages.map((m, i) => (
                <MessageBubble
                  key={i}
                  msg={m}
                  onShowCitations={() => m.citations && setOpenCitations(m.citations)}
                  onCopy={copyText}
                />
              ))}

              {/* Typing / transcribing indicator */}
              {(sending || transcribing) && (
                <div className="flex items-start gap-3">
                  <div className="h-8 w-8 rounded-full bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-200 flex items-center justify-center shrink-0">
                    <Bot size={17} />
                  </div>
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3">
                    <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                      <span>{transcribing ? "Transcribing audio" : "Retrieving policy excerpts"}</span>
                      <span className="flex gap-1">
                        {[0, 1, 2].map((i) => (
                          <span
                            key={i}
                            className="inline-block w-1.5 h-1.5 bg-brand-500 rounded-full animate-bounce"
                            style={{ animationDelay: `${i * 160}ms` }}
                          />
                        ))}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {err && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-200 text-sm flex items-start justify-between gap-2">
                  <span>{err}</span>
                  <button onClick={() => setErr(null)} className="shrink-0 hover:opacity-70"><X size={14} /></button>
                </div>
              )}
            </div>
          </div>

          {/* Composer */}
          <div className="border-t border-slate-200 dark:border-slate-800 p-3 sm:p-4 bg-white dark:bg-slate-900">
            <div className="max-w-3xl mx-auto">
              {isListening && (
                <div className="mb-2 flex items-center gap-2 text-xs text-rose-500 font-medium">
                  <span className="w-2 h-2 bg-rose-500 rounded-full animate-pulse" />
                  Listening… speak clearly
                </div>
              )}
              {isRecording && (
                <div className="mb-2 flex items-center gap-2 text-xs text-rose-500 font-medium">
                  <span className="w-2 h-2 bg-rose-500 rounded-full animate-pulse" />
                  Recording… click mic to stop &amp; transcribe
                </div>
              )}
              <div
                className={`flex items-end gap-2 bg-slate-50 dark:bg-slate-950 border rounded-2xl p-2 transition-colors ${
                  isVoiceActive
                    ? "border-rose-400 dark:border-rose-600 ring-1 ring-rose-300 dark:ring-rose-800"
                    : "border-slate-200 dark:border-slate-800 focus-within:border-brand-400 dark:focus-within:border-brand-600"
                }`}
              >
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(e) => { if (e.target.value.length <= MAX_CHARS) setInput(e.target.value); }}
                  onKeyDown={onKey}
                  rows={1}
                  placeholder={isVoiceActive ? "Listening…" : "Ask about HR policy… (Enter to send, Shift+Enter for newline)"}
                  className="flex-1 bg-transparent outline-none resize-none px-2 py-2 max-h-40 text-sm"
                  disabled={sending}
                />
                <div className="flex items-center gap-1 pb-0.5 shrink-0">
                  {/* Mic button */}
                  <button
                    onClick={toggleVoice}
                    disabled={sending}
                    title={isVoiceActive ? "Stop recording" : "Voice input (Chrome/Edge: real-time · Others: Whisper)"}
                    className={`rounded-xl p-2 transition-colors disabled:opacity-50 ${
                      isVoiceActive
                        ? "bg-rose-100 dark:bg-rose-900/40 text-rose-600 hover:bg-rose-200 dark:hover:bg-rose-800/50"
                        : "text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
                    }`}
                  >
                    {isVoiceActive ? <MicOff size={17} /> : <Mic size={17} />}
                  </button>
                  {/* Send button */}
                  <button
                    onClick={() => send()}
                    disabled={!input.trim() || sending}
                    className="bg-brand-600 hover:bg-brand-700 text-white rounded-xl p-2 disabled:opacity-40 transition-colors"
                  >
                    {sending ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} />}
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between mt-1.5 px-1">
                <p className="text-[11px] text-slate-400 dark:text-slate-500">
                  Answers come strictly from uploaded HR documents.
                </p>
                {input.length > 500 && (
                  <span className={`text-[11px] shrink-0 tabular-nums ${input.length > MAX_CHARS * 0.9 ? "text-rose-500" : "text-slate-400"}`}>
                    {input.length}/{MAX_CHARS}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Citations panel */}
        <CitationsPanel citations={openCitations} onClose={() => setOpenCitations(null)} />
      </div>
    </Shell>
  );
}

// ── Welcome screen ─────────────────────────────────────────────────────────
function Welcome({ onSample }: { onSample: (q: string) => void }) {
  const samples = [
    { icon: "🌴", text: "How many casual leaves do I get per year?" },
    { icon: "📋", text: "What's the policy on probation period?" },
    { icon: "💰", text: "When is salary credited and how is it structured?" },
    { icon: "🏠", text: "What's the work-from-home policy?" },
  ];
  return (
    <div className="text-center py-12">
      <div className="mx-auto h-16 w-16 rounded-2xl bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300 flex items-center justify-center mb-4">
        <Bot size={30} />
      </div>
      <h2 className="text-xl font-semibold">HR Policy Assistant</h2>
      <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 max-w-xs mx-auto">
        Ask anything about company HR policies. Answers are grounded in your uploaded documents — no guessing.
      </p>
      <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
        Click a question below or type your own.
      </p>
      <div className="grid sm:grid-cols-2 gap-3 mt-6 max-w-2xl mx-auto">
        {samples.map((s) => (
          <button
            key={s.text}
            onClick={() => onSample(s.text)}
            className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm hover:border-brand-400 dark:hover:border-brand-600 hover:bg-brand-50 dark:hover:bg-brand-900/20 transition-all group"
          >
            <span className="mr-2 text-base">{s.icon}</span>
            <span className="group-hover:text-brand-700 dark:group-hover:text-brand-300 transition-colors">{s.text}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Message bubble ─────────────────────────────────────────────────────────
function MessageBubble({
  msg,
  onShowCitations,
  onCopy,
}: {
  msg: Msg;
  onShowCitations: () => void;
  onCopy: (t: string) => void;
}) {
  const isUser = msg.role === "user";
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    onCopy(msg.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const timeStr = msg.timestamp
    ? new Date(msg.timestamp).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
    : "";

  const confidenceColor =
    typeof msg.confidence === "number"
      ? msg.confidence > 0.7
        ? "text-emerald-600 dark:text-emerald-400"
        : msg.confidence > 0.4
        ? "text-amber-600 dark:text-amber-400"
        : "text-rose-500"
      : "";

  return (
    <div className={`flex gap-3 group ${isUser ? "justify-end" : "justify-start"}`}>
      {!isUser && (
        <div className="h-8 w-8 rounded-full bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-200 flex items-center justify-center shrink-0 mt-0.5">
          <Bot size={17} />
        </div>
      )}

      <div className={`max-w-[85%] sm:max-w-[78%] min-w-0 ${isUser ? "order-1" : ""}`}>
        <div
          className={`rounded-2xl px-4 py-3 relative ${
            isUser
              ? "bg-brand-600 text-white"
              : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          }`}
        >
          {/* Copy button — visible on hover */}
          <button
            onClick={handleCopy}
            className={`absolute top-2 right-2 p-1 rounded-md opacity-0 group-hover:opacity-100 transition-opacity ${
              isUser
                ? "text-white/60 hover:text-white hover:bg-white/20"
                : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
            title="Copy message"
          >
            {copied ? <Check size={12} /> : <Copy size={12} />}
          </button>

          {isUser ? (
            <p className="whitespace-pre-wrap pr-6 text-sm">{msg.content}</p>
          ) : (
            <div className="prose-chat pr-6">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
            </div>
          )}
        </div>

        {/* Metadata row */}
        <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 px-1 text-[11px] text-slate-400 dark:text-slate-500 ${isUser ? "justify-end" : ""}`}>
          {timeStr && <span>{timeStr}</span>}
          {!isUser && (
            <>
              {typeof msg.confidence === "number" && (
                <span className={`font-semibold ${confidenceColor}`}>
                  {(msg.confidence * 100).toFixed(0)}% match
                </span>
              )}
              {msg.provider && (
                <span>{msg.provider} · {msg.model}</span>
              )}
              {msg.usage && <span>{msg.usage.total_tokens} tokens</span>}
              {typeof msg.cost === "number" && msg.cost > 0 && (
                <span>~${msg.cost.toFixed(5)}</span>
              )}
              {msg.citations && msg.citations.length > 0 && (
                <button
                  onClick={onShowCitations}
                  className="flex items-center gap-1 text-brand-600 dark:text-brand-400 hover:underline"
                >
                  <BookOpen size={11} />
                  {msg.citations.length} source{msg.citations.length === 1 ? "" : "s"}
                  <ChevronRight size={11} />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {isUser && (
        <div className="h-8 w-8 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center shrink-0 order-2 mt-0.5">
          <UserIcon size={17} />
        </div>
      )}
    </div>
  );
}

// ── Citations side panel ───────────────────────────────────────────────────
function CitationsPanel({ citations, onClose }: { citations: Citation[] | null; onClose: () => void }) {
  if (!citations) return null;
  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="flex-1 bg-black/30 backdrop-blur-[1px]" onClick={onClose} />
      <div className="w-full sm:w-[30rem] bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 overflow-y-auto flex flex-col">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between sticky top-0 bg-white dark:bg-slate-900 z-10">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <BookOpen size={15} /> Retrieved Sources
            <span className="ml-1 text-xs font-normal text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded-full">
              {citations.length}
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X size={15} />
          </button>
        </div>
        <div className="p-4 space-y-4 flex-1">
          {citations.map((c, i) => (
            <div key={i} className="border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
              <div className="flex items-start justify-between gap-2 mb-2">
                <span className="font-medium text-xs text-slate-700 dark:text-slate-300 leading-snug">
                  [{i + 1}] {c.filename}
                </span>
                <span
                  className={`text-[11px] font-semibold shrink-0 ${
                    c.score > 0.7 ? "text-emerald-600 dark:text-emerald-400"
                    : c.score > 0.4 ? "text-amber-600 dark:text-amber-400"
                    : "text-slate-500"
                  }`}
                >
                  {(c.score * 100).toFixed(0)}% match
                </span>
              </div>
              <p className="text-sm whitespace-pre-wrap text-slate-700 dark:text-slate-300 leading-relaxed">
                {c.text}
              </p>
            </div>
          ))}
          {citations.length === 0 && (
            <p className="text-sm text-slate-500 text-center py-4">No sources retrieved for this answer.</p>
          )}
        </div>
      </div>
    </div>
  );
}
