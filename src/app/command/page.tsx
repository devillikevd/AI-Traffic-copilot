"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

interface Decision {
  id: string;
  priority: "P0" | "P1" | "P2" | "P3" | "P4";
  actionType: string;
  junctionId: string;
  junctionName: string;
  title: string;
  description: string;
  specificAction: string;
  expectedOutcome: string;
  timeToAct: string;
  timestamp: string;
  acknowledged: boolean;
  deployed: boolean;
  signalChange: { phase: string; delta_sec: number } | null;
  diversionRoute: string | null;
  officerCount: number | null;
  autoActionable: boolean;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  language: string;
  timestamp: string;
  isLoading?: boolean;
}

const PRIORITY_CONFIG: Record<Decision["priority"], { color: string; bg: string; border: string; label: string; pulse: boolean }> = {
  P0: { color: "#FF3B3B", bg: "#FF3B3B11", border: "#FF3B3B44", label: "CRITICAL", pulse: true },
  P1: { color: "#FF6B00", bg: "#FF6B0011", border: "#FF6B0044", label: "HIGH", pulse: true },
  P2: { color: "#FFB800", bg: "#FFB80011", border: "#FFB80044", label: "MEDIUM", pulse: false },
  P3: { color: "#00D4FF", bg: "#00D4FF11", border: "#00D4FF44", label: "LOW", pulse: false },
  P4: { color: "#7BA7C8", bg: "#7BA7C811", border: "#7BA7C844", label: "INFO", pulse: false },
};

const ACTION_ICONS: Record<string, string> = {
  SIGNAL_ADJUST: "🚦",
  DIVERSION_ROUTE: "🔀",
  OFFICER_DEPLOY: "👮",
  EMERGENCY_CORRIDOR: "🚨",
  PUBLIC_ALERT: "📢",
  SPEED_ADVISORY: "⚡",
  CLOSE_ENTRY: "🚫",
  MAINTENANCE: "🔧",
};

const API_BASE = process.env.NEXT_PUBLIC_API_URL || window.location.origin;

const LANG_FLAGS: Record<string, string> = { en: "🇬🇧", hi: "🇮🇳", kn: "🏳" };

const QUICK_QUESTIONS = [
  { text: "Silk Board kyun jam hai?", lang: "hi" },
  { text: "Which junction needs help NOW?", lang: "en" },
  { text: "Ambulance ke liye best route?", lang: "hi" },
  { text: "Next 1hr traffic prediction?", lang: "en" },
  { text: "Aaj kitna CO₂ save hua?", lang: "hi" },
  { text: "Silk Board yaake jam aagide?", lang: "kn" },
];

function DecisionCard({ d, onAck, onDeploy }: { d: Decision; onAck: (id: string) => void; onDeploy: (id: string) => void }) {
  const cfg = PRIORITY_CONFIG[d.priority];
  const [expanded, setExpanded] = useState(d.priority === "P0" || d.priority === "P1");

  const timeAgo = (() => {
    const diff = Math.floor((Date.now() - new Date(d.timestamp).getTime()) / 1000);
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    const hours = Math.floor(diff / 3600);
    return `${hours}h ago`;
  })();

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 12 }}
      className="overflow-hidden rounded-[2rem] border border-white/10 bg-[#08111E]/90 shadow-[0_22px_60px_rgba(0,0,0,0.35)]"
    >
      <button
        type="button"
        className="w-full p-5 text-left"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span
              className="inline-flex h-12 w-12 items-center justify-center rounded-3xl text-xl"
              style={{ background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.border}` }}
            >
              {d.priority}
            </span>
            <div>
              <p className="text-sm uppercase tracking-[0.28em] text-[#87B7F9]">{cfg.label}</p>
              <h3 className="mt-1 text-base font-semibold text-white">{ACTION_ICONS[d.actionType] || "⚡"} {d.title}</h3>
              <div className="mt-2 flex flex-wrap gap-2 text-xs text-text-secondary">
                <span>{timeAgo}</span>
                <span>•</span>
                <span>{d.timeToAct}</span>
                {d.autoActionable && <span className="rounded-full border border-cyan-400/20 bg-cyan-500/10 px-2 py-0.5">AUTO</span>}
              </div>
            </div>
          </div>
          <div className="flex flex-col items-end gap-2 text-right">
            <span className="text-xs text-text-secondary">{d.junctionName}</span>
            <span className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] uppercase tracking-[0.22em]" style={{ borderColor: cfg.border, color: cfg.color }}>
              {d.deployed ? "DEPLOYED" : d.acknowledged ? "ACKNOWLEDGED" : "PENDING"}
            </span>
          </div>
        </div>
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="border-t border-white/10 bg-[#071019]/95 px-5 py-4"
          >
            <p className="text-sm leading-6 text-text-secondary whitespace-pre-wrap">{d.description}</p>

            <div className="mt-4 space-y-4">
              <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
                <p className="text-[10px] uppercase tracking-[0.3em] text-[#7BA7C8]">Action Required</p>
                <p className="mt-2 text-sm text-white">{d.specificAction}</p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
                  <p className="text-[10px] uppercase tracking-[0.3em] text-[#7BA7C8]">Expected Outcome</p>
                  <p className="mt-2 text-sm text-white">{d.expectedOutcome}</p>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {d.signalChange && (
                    <div className="rounded-3xl border border-white/10 bg-white/5 p-4 text-sm text-white">
                      <span className="block text-xs uppercase tracking-[0.26em] text-[#87B7F9]">Signal</span>
                      <p className="mt-2">🚦 +{d.signalChange.delta_sec}s {d.signalChange.phase}</p>
                    </div>
                  )}
                  {d.diversionRoute && (
                    <div className="rounded-3xl border border-white/10 bg-white/5 p-4 text-sm text-white">
                      <span className="block text-xs uppercase tracking-[0.26em] text-[#87B7F9]">Diversion</span>
                      <p className="mt-2">🔀 {d.diversionRoute}</p>
                    </div>
                  )}
                  {d.officerCount !== null && (
                    <div className="rounded-3xl border border-white/10 bg-white/5 p-4 text-sm text-white">
                      <span className="block text-xs uppercase tracking-[0.26em] text-[#87B7F9]">Field Team</span>
                      <p className="mt-2">👮 {d.officerCount} officers</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                {!d.acknowledged && (
                  <button
                    type="button"
                    onClick={() => onAck(d.id)}
                    className="flex-1 rounded-2xl border px-4 py-3 text-sm font-semibold uppercase tracking-[0.15em] text-white transition hover:bg-white/5"
                    style={{ borderColor: cfg.border }}
                  >
                    ✓ Acknowledge
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onDeploy(d.id)}
                  className="flex-1 rounded-2xl bg-gradient-to-r from-cyan-400 to-blue-500 px-4 py-3 text-sm font-semibold uppercase tracking-[0.15em] text-slate-950 shadow-[0_18px_40px_rgba(56,189,248,0.24)] transition hover:brightness-110"
                >
                  ⚡ Deploy Now
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function ChatBubble({ msg }: { msg: ChatMessage }) {
  const isUser = msg.role === "user";

  return (
    <div className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[84%] ${isUser ? "order-2" : "order-1"}`}>
        <div className={`rounded-[2rem] border px-4 py-3 text-sm leading-6 ${isUser ? "rounded-br-none border-cyan-400/20 bg-cyan-500/10 text-white" : "rounded-tl-none border-white/10 bg-[#0F1C2B]/95 text-text-primary"}`}>
          {msg.isLoading ? (
            <div className="flex items-center gap-2 text-sm text-[#9CC9F0]">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-cyan-300" />
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-cyan-300" />
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-cyan-300" />
            </div>
          ) : (
            <p className="whitespace-pre-wrap">{msg.content}</p>
          )}
        </div>
        <div className="mt-2 flex items-center gap-2 text-[11px] text-text-secondary">
          <span>{new Date(msg.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>
          {!isUser && msg.language && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/5 px-2 py-1 text-[11px] text-[#A2D2FF]">
              {LANG_FLAGS[msg.language] || "🌐"} {msg.language.toUpperCase()}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CommandPage() {
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "0",
      role: "assistant",
      content:
        "Namaste! Main COPILOT hoon — Bengaluru Traffic Command AI Assistant.\n\nMujhse Hindi, Kannada, ya English mein puchh sakte ho:\n• Junction status\n• Traffic predictions\n• Emergency routing\n• Signal recommendations\n\nKya puchna hai aapko?",
      language: "hi",
      timestamp: new Date().toISOString(),
    },
  ]);
  const [inputText, setInputText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isLoadingD, setIsLoadingD] = useState(false);
  const [activeFilter, setActiveFilter] = useState("ALL");
  const [sessionId] = useState(() => `session-${Date.now()}`);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const fetchDecisions = useCallback(async () => {
    setIsLoadingD(true);
    try {
      const response = await fetch(`${API_BASE}/api/decisions`);
      if (!response.ok) throw new Error("Decision service unavailable");
      const payload = await response.json();
      setDecisions(payload);
    } catch {
      setDecisions([
        {
          id: "d1",
          priority: "P0",
          actionType: "EMERGENCY_CORRIDOR",
          junctionId: "silk-board",
          junctionName: "Silk Board Junction",
          title: "EMERGENCY CORRIDOR — Silk Board Junction",
          description: "Emergency vehicle detected. Density 92% blocking passage.",
          specificAction: "Hold ALL signals RED at Silk Board except emergency lane. Extend green 45s.",
          expectedOutcome: "Vehicle clears in 90 seconds.",
          timeToAct: "< 30 seconds",
          timestamp: new Date().toISOString(),
          acknowledged: false,
          deployed: false,
          signalChange: { phase: "EMERGENCY_CLEAR", delta_sec: 45 },
          diversionRoute: null,
          officerCount: null,
          autoActionable: true,
        },
        {
          id: "d2",
          priority: "P1",
          actionType: "DIVERSION_ROUTE",
          junctionId: "marathahalli",
          junctionName: "Marathahalli Bridge",
          title: "CRITICAL + RISING — Marathahalli Bridge",
          description: "Density 85% and rising. 30-min prediction: 91%.",
          specificAction: "Activate diversion via ORR West → Sarjapur Road. Extend NS green +30s.",
          expectedOutcome: "Density stabilized at ~70% in 8 minutes.",
          timeToAct: "< 2 minutes",
          timestamp: new Date(Date.now() - 180000).toISOString(),
          acknowledged: false,
          deployed: false,
          signalChange: { phase: "NS", delta_sec: 30 },
          diversionRoute: "ORR West → Sarjapur Road",
          officerCount: null,
          autoActionable: false,
        },
        {
          id: "d3",
          priority: "P2",
          actionType: "SIGNAL_ADJUST",
          junctionId: "kr-puram",
          junctionName: "KR Puram Bridge",
          title: "SIGNAL ADJUSTMENT — KR Puram Bridge",
          description: "Density 73% exceeds optimal. Signal tuning recommended.",
          specificAction: "Adjust cycle +15s green on congested approach.",
          expectedOutcome: "Density reduces to ~61% within 5 minutes.",
          timeToAct: "< 5 minutes",
          timestamp: new Date(Date.now() - 360000).toISOString(),
          acknowledged: true,
          deployed: false,
          signalChange: { phase: "CONGESTED_APPROACH", delta_sec: 15 },
          diversionRoute: null,
          officerCount: null,
          autoActionable: false,
        },
      ]);
    } finally {
      setIsLoadingD(false);
    }
  }, []);

  useEffect(() => {
    fetchDecisions();
  }, [fetchDecisions]);

  useEffect(() => {
    const interval = setInterval(fetchDecisions, 30000);
    return () => clearInterval(interval);
  }, [fetchDecisions]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleAck = async (id: string) => {
    try {
      await fetch(`${API_BASE}/api/decisions/${id}/acknowledge`, { method: "POST" });
    } catch {
      // ignore network failures for demo
    }
    setDecisions((prev) => prev.map((d) => (d.id === id ? { ...d, acknowledged: true } : d)));
  };

  const handleDeploy = async (id: string) => {
    try {
      await fetch(`${API_BASE}/api/decisions/${id}/deploy`, { method: "POST" });
    } catch {
      // ignore network failures for demo
    }
    setDecisions((prev) => prev.map((d) => (d.id === id ? { ...d, deployed: true, acknowledged: true } : d)));
  };

  const sendMessage = async (text?: string, language?: string) => {
    const message = (text ?? inputText).trim();
    const msgLang = language ?? "en";
    if (!message || isSending) return;

    setInputText("");
    setIsSending(true);

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: message,
      language: msgLang,
      timestamp: new Date().toISOString(),
    };

    const loadingMsg: ChatMessage = {
      id: `assistant-loading-${Date.now()}`,
      role: "assistant",
      content: "",
      language: msgLang,
      timestamp: new Date().toISOString(),
      isLoading: true,
    };

    setMessages((prev) => [...prev, userMsg, loadingMsg]);

    try {
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, session_id: sessionId, include_live_data: true }),
      });
      const data = await res.json();
      const content = data.answer || data.reply || "Gemini response unavailable.";
      const responseLanguage = data.language || msgLang;

      setMessages((prev) => [
        ...prev.filter((m) => !m.isLoading),
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content,
          language: responseLanguage,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev.filter((m) => !m.isLoading),
        {
          id: `assistant-error-${Date.now()}`,
          role: "assistant",
          content: "⚠️ Gemini assistant unavailable. Ensure backend is running and the chat API is reachable.",
          language: "en",
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsSending(false);
      inputRef.current?.focus();
    }
  };

  const filteredDecisions = useMemo(
    () => decisions.filter((d) => activeFilter === "ALL" || d.priority === activeFilter),
    [activeFilter, decisions]
  );

  const criticalCount = useMemo(
    () => decisions.filter((d) => d.priority === "P0" || d.priority === "P1").length,
    [decisions]
  );

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#050A14] text-white">
      <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-20" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(56,189,248,0.2),_transparent_35%)]" />

      <header className="relative z-10 border-b border-white/10 bg-[#06101E]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4 px-6 py-5">
          <div>
            <p className="text-xs uppercase tracking-[0.32em] text-cyan-300/80">COMMAND CENTER</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">AI Traffic Command</h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/"
              className="rounded-2xl border border-cyan-400/20 bg-white/5 px-4 py-2 text-sm text-cyan-100 transition hover:border-cyan-300/30 hover:bg-cyan-500/10"
            >
              ← Dashboard
            </Link>
            <Link
              href="/prediction"
              className="rounded-2xl border border-cyan-400/20 bg-white/5 px-4 py-2 text-sm text-cyan-100 transition hover:border-cyan-300/30 hover:bg-cyan-500/10"
            >
              ML Predict →
            </Link>
          </div>
        </div>
      </header>

      <main className="relative mx-auto grid max-w-[1600px] gap-6 px-6 pb-16 xl:grid-cols-[1.05fr_0.95fr]">
        <section className="rounded-[2rem] border border-white/10 bg-[#07121F]/95 p-6 shadow-[0_40px_90px_rgba(0,0,0,0.35)]">
          <div className="mb-6 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm uppercase tracking-[0.3em] text-cyan-300/80">Priority feed</p>
              <h2 className="mt-2 text-2xl font-semibold text-white">Decision pipeline</h2>
            </div>
            <div className="flex items-center gap-3 rounded-3xl border border-cyan-500/10 bg-cyan-500/10 px-4 py-3 text-sm text-cyan-100">
              <span className="flex h-3 w-3 rounded-full bg-red-500 shadow-[0_0_15px_rgba(255,59,59,0.35)]" />
              {criticalCount} critical actions
            </div>
          </div>

          <div className="mb-4 flex flex-wrap gap-2">
            {(["ALL", "P0", "P1", "P2", "P3", "P4"] as const).map((filter) => {
              const cfg = filter === "ALL" ? null : PRIORITY_CONFIG[filter as Decision["priority"]];
              const active = activeFilter === filter;
              return (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setActiveFilter(filter)}
                  className="rounded-full border px-3 py-2 text-xs font-semibold uppercase tracking-[0.24em] transition"
                  style={
                    active
                      ? { background: cfg?.color || "#0EA5E9", color: "#050A14", borderColor: "transparent" }
                      : { color: cfg?.color || "#7BA7C8", borderColor: cfg?.border || "#1F3A5C" }
                  }
                >
                  {filter}
                </button>
              );
            })}
          </div>

          <div className="space-y-4">
            {isLoadingD ? (
              <div className="rounded-[2rem] border border-dashed border-cyan-500/30 bg-[#0E1A29]/90 p-10 text-center text-sm text-cyan-200">
                Refreshing decisions and scanning junction telemetry...
              </div>
            ) : filteredDecisions.length === 0 ? (
              <div className="rounded-[2rem] border border-dashed border-white/10 bg-[#0E1A29]/90 p-10 text-center text-sm text-text-secondary">
                <p className="text-2xl">✅</p>
                <p className="mt-3 text-lg text-white">No pending decisions right now.</p>
                <p className="mt-2">All systems are operating within safe tolerance.</p>
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {filteredDecisions
                  .slice()
                  .sort((a, b) => a.priority.localeCompare(b.priority))
                  .map((decision) => (
                    <DecisionCard key={decision.id} d={decision} onAck={handleAck} onDeploy={handleDeploy} />
                  ))}
              </AnimatePresence>
            )}
          </div>
        </section>

        <section className="rounded-[2rem] border border-white/10 bg-[#081322]/95 p-6 shadow-[0_40px_90px_rgba(0,0,0,0.35)]">
          <div className="mb-6 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm uppercase tracking-[0.3em] text-[#89B9FF]/80">Gemini AI chat</p>
              <h2 className="mt-2 text-2xl font-semibold text-white">Police AI Assistant</h2>
            </div>
            <div className="rounded-3xl border border-cyan-500/20 bg-white/5 px-4 py-3 text-xs uppercase tracking-[0.24em] text-cyan-100">
              EN / HI / KN
            </div>
          </div>

          <div className="flex h-[520px] flex-col overflow-hidden rounded-[2rem] border border-white/10 bg-[#06111F]/95">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4 bg-[#07131E]/90">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-3xl bg-cyan-500/10 text-xl text-cyan-200">🤖</span>
                <div>
                  <p className="text-sm uppercase tracking-[0.25em] text-[#7BA7C8]">Live operator</p>
                  <p className="text-base font-semibold text-white">COPILOT</p>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs uppercase tracking-[0.28em] text-cyan-100">
                <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_14px_rgba(52,211,153,0.4)]" />
                ONLINE
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 scrollbar-thin scrollbar-thumb-cyan-500/20 scrollbar-track-transparent">
              <div className="flex flex-col gap-4">
                {messages.map((msg) => (
                  <ChatBubble key={msg.id} msg={msg} />
                ))}
                <div ref={chatEndRef} />
              </div>
            </div>

            <div className="border-t border-white/10 bg-[#081720]/95 p-4">
              <div className="mb-4 flex flex-wrap gap-2">
                {QUICK_QUESTIONS.map((quick) => (
                  <button
                    key={quick.text}
                    type="button"
                    onClick={() => sendMessage(quick.text, quick.lang)}
                    className="rounded-full border border-[#1A3A5C] bg-white/5 px-3 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#A9D0FF] transition hover:border-cyan-400/30 hover:bg-cyan-500/10"
                  >
                    {quick.text}
                  </button>
                ))}
              </div>

              <div className="flex gap-3 rounded-3xl border border-white/10 bg-[#06111F]/90 px-3 py-2">
                <input
                  ref={inputRef}
                  value={inputText}
                  onChange={(event) => setInputText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder="Hindi, Kannada, ya English mein puchhein..."
                  className="flex-1 bg-transparent px-3 py-3 text-sm text-white outline-none placeholder:text-[#4B6A87]"
                />
                <button
                  type="button"
                  onClick={() => sendMessage()}
                  disabled={isSending || !inputText.trim()}
                  className="inline-flex items-center justify-center rounded-3xl bg-gradient-to-r from-cyan-400 to-blue-500 px-5 py-3 text-sm font-semibold uppercase tracking-[0.18em] text-slate-950 transition disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSending ? "Sending…" : "Send"}
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
