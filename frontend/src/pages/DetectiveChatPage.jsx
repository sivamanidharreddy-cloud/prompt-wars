import React, { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Bot, Cpu, Send, Sparkles, Trash2, User } from "lucide-react";
import { apiRequest } from "../api";
import { useAuth } from "../context/AuthContext";

const QUICK_PROMPTS = [
  "Search for found smartphones near the library",
  "Explain match #1",
  "Help me report a lost backpack",
  "How does ownership verification work?",
];

export default function DetectiveChatPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const initialMatchId = searchParams.get("matchId");

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [meta, setMeta] = useState({ actions: [], matches: [], mode: "deterministic_fallback" });
  const endRef = useRef(null);

  useEffect(() => {
    if (!user) return;
    apiRequest("/detective/history")
      .then((hist) => setMessages(hist))
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (initialMatchId && user) {
      setInput(`Explain match #${initialMatchId}`);
    }
  }, [initialMatchId, user]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async (textOverride) => {
    const content = (textOverride ?? input).trim();
    if (!content || !user || sending) return;
    setSending(true);
    setInput("");
    setMessages((prev) => [...prev, { id: `tmp-${Date.now()}`, role: "user", content }]);
    try {
      const res = await apiRequest("/detective/chat", {
        method: "POST",
        body: JSON.stringify({
          message: content,
          match_id: initialMatchId ? Number(initialMatchId) : null,
        }),
      });
      setMessages((prev) => [
        ...prev,
        { id: `bot-${Date.now()}`, role: "assistant", content: res.reply },
      ]);
      setMeta({
        actions: res.suggested_actions || [],
        matches: res.referenced_matches || [],
        mode: res.analysis_mode || "deterministic_fallback",
      });
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { id: `err-${Date.now()}`, role: "assistant", content: `Error: ${err.message}` },
      ]);
    } finally {
      setSending(false);
    }
  };

  const clearHistory = async () => {
    if (!user) return;
    await apiRequest("/detective/history", { method: "DELETE" });
    setMessages([]);
    setMeta({ actions: [], matches: [], mode: "deterministic_fallback" });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="pill-aurora mb-2">CONVERSATIONAL AGENT</span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold italic text-white flex items-center gap-2.5">
            <Bot className="h-7 w-7 text-sky-400" /> Detective AI Assistant
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Natural-language item search, match explanations, verification guidance, and recovery orchestration.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900/90 px-3 py-1 text-xs text-slate-300">
            <Cpu className="h-3.5 w-3.5 text-cyan-400" />
            {meta.mode === "deterministic_fallback" ? "Deterministic NLU Fallback" : `Live AI (${meta.mode})`}
          </span>
          {user && (
            <button onClick={clearHistory} aria-label="Clear chat history" className="btn-secondary text-xs py-1.5 px-3">
              <Trash2 className="h-3.5 w-3.5" /> Clear
            </button>
          )}
        </div>
      </div>

      {!user ? (
        <div className="glass-card rounded-2xl p-8 text-center space-y-4">
          <p className="text-slate-300">Sign in to start an investigative session with Detective AI.</p>
          <Link to="/auth" className="btn-primary">Sign In / Launch Demo</Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Chat Panel */}
          <div className="lg:col-span-2 glass-card rounded-2xl flex flex-col h-[560px]">
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {messages.length === 0 && (
                <div className="rounded-2xl border border-cyan-500/25 bg-cyan-500/10 p-5 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-cyan-300">
                    <Sparkles className="h-4 w-4" /> Detective AI Ready
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Ask me to search found reports, explain why two items matched, guide you through filing a report,
                    or walk through blind ownership verification. I never disclose sealed owner clues.
                  </p>
                </div>
              )}

              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex items-start gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  {msg.role === "assistant" && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-cyan-500/20 border border-cyan-400/30">
                      <Bot className="h-4 w-4 text-cyan-300" />
                    </div>
                  )}
                  <div
                    className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed ${
                      msg.role === "user"
                        ? "bg-gradient-to-r from-blue-600 to-purple-600 text-white"
                        : "bg-slate-900/90 border border-slate-800 text-slate-200"
                    }`}
                  >
                    {msg.content}
                  </div>
                  {msg.role === "user" && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-800 border border-slate-700">
                      <User className="h-4 w-4 text-slate-300" />
                    </div>
                  )}
                </div>
              ))}
              <div ref={endRef} />
            </div>

            {/* Suggested Prompts */}
            <div className="px-4 py-2 border-t border-slate-800/80 flex flex-wrap gap-2">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendMessage(q)}
                  className="rounded-full bg-slate-900 border border-slate-700/70 px-3 py-1 text-[11px] text-slate-300 hover:border-cyan-400/50 hover:text-cyan-300 transition"
                >
                  {q}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="p-4 border-t border-slate-800 flex items-center gap-2.5"
            >
              <label htmlFor="detective-chat-input" className="sr-only">Message Detective AI</label>
              <input
                id="detective-chat-input"
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask Detective AI about items, matches, or verification..."
                className="input-dark flex-1"
              />
              <button type="submit" disabled={sending || !input.trim()} aria-label="Send message" className="btn-primary px-4">
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>

          {/* Context Sidebar */}
          <div className="glass-card rounded-2xl p-5 space-y-5 h-fit">
            <div>
              <h2 className="font-display text-sm font-bold uppercase tracking-wider text-cyan-400">
                Recommended Actions
              </h2>
              <div className="mt-3 space-y-2">
                {(meta.actions.length
                  ? meta.actions
                  : [
                      { label: "Browse AI Matches", route: "/matches" },
                      { label: "Report Lost Item", route: "/report-lost" },
                      { label: "Ownership Verification", route: "/verification" },
                    ]
                ).map((a) => (
                  <Link key={a.label} to={a.route} className="btn-secondary w-full justify-start text-xs">
                    <Sparkles className="h-3.5 w-3.5 text-cyan-400" /> {a.label}
                  </Link>
                ))}
              </div>
            </div>

            {meta.matches.length > 0 && (
              <div className="space-y-2.5 pt-3 border-t border-slate-800">
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-400">
                  Referenced Matches
                </h3>
                {meta.matches.map((m) => (
                  <div key={m.match_id} className="rounded-xl bg-slate-950/75 border border-slate-800 p-3 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white">Match #{m.match_id}</span>
                      <span className="text-cyan-300 font-bold">{m.overall_confidence}%</span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {m.lost_item} ↔ {m.found_item}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
