import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Bot,
  ChevronDown,
  ChevronUp,
  Clock,
  Cpu,
  Eye,
  Image as ImageIcon,
  Layers,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { apiRequest } from "../api";
import { ScoreRing, WorkflowPipelineStepper } from "../components/Charts";
import { useAuth } from "../context/AuthContext";

export default function MatchesPage() {
  const { user } = useAuth();
  const [matches, setMatches] = useState([]);
  const [scope, setScope] = useState("all");
  const [expandedId, setExpandedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [recomputing, setRecomputing] = useState(false);

  const fetchMatches = async () => {
    setLoading(true);
    try {
      const qs = scope === "demo" ? "?is_demo=true" : scope === "live" ? "?is_demo=false" : "";
      const res = await apiRequest(`/matches${qs}`);
      setMatches(res);
      if (res.length > 0 && expandedId === null) {
        setExpandedId(res[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMatches();
  }, [scope]);

  const handleRecompute = async () => {
    if (!user) return;
    setRecomputing(true);
    try {
      await apiRequest("/matches/recompute", { method: "POST" });
      await fetchMatches();
    } finally {
      setRecomputing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="glass-card rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-l-2 border-l-blue-500">
        <div>
          <span className="pill-aurora mb-2">FORENSIC MATCHING STUDIO</span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold italic text-white">Detailed AI Matching Results</h1>
          <p className="text-sm text-slate-400 mt-1">
            5-signal similarity ranking (Visual 30% · Semantic 25% · Features 15% · Geo 15% · Time 15%) — Similarity scores are NOT verified ownership
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl bg-[#02040a] border border-blue-500/20 p-1 text-xs">
            {[
              { id: "all", label: "All Matches" },
              { id: "live", label: "Live Users" },
              { id: "demo", label: "Demo Pairs" },
            ].map((opt) => (
              <button
                key={opt.id}
                onClick={() => setScope(opt.id)}
                className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                  scope === opt.id
                    ? "bg-gradient-to-r from-blue-600 to-cyan-500 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {user && (
            <button onClick={handleRecompute} disabled={recomputing} className="btn-secondary text-xs">
              <RefreshCw className={`h-3.5 w-3.5 ${recomputing ? "animate-spin" : ""}`} />
              {recomputing ? "Re-scoring..." : "Re-run Matching"}
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="glass-card rounded-2xl p-10 text-center text-slate-400 text-sm">
          Analyzing multimodal evidence...
        </div>
      ) : matches.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center space-y-3">
          <p className="text-slate-300 font-medium">No matches found in this filter scope yet.</p>
          <div className="flex justify-center gap-3">
            <Link to="/report-lost" className="btn-primary text-xs">Report Lost Item</Link>
            <Link to="/report-found" className="btn-secondary text-xs">Report Found Item</Link>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {matches.map((m, idx) => {
            const isExpanded = expandedId === m.id;
            const isFallback = m.analysis_mode === "deterministic_fallback";
            return (
              <div key={m.id} className="glass-card glass-card-hover rounded-3xl p-5 sm:p-6 space-y-5 border border-slate-700/50">
                {/* Header */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <ScoreRing score={m.overall_confidence} size={74} />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-cyan-500/15 border border-cyan-500/30 px-2 py-0.5 text-[11px] font-bold text-cyan-300">
                          RANK #{idx + 1} · CASE #{m.id}
                        </span>
                        {m.is_demo && (
                          <span className="rounded-full bg-purple-500/20 border border-purple-500/40 px-2.5 py-0.5 text-[10px] font-bold text-purple-200">
                            DEMO DATA
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold border ${
                            isFallback
                              ? "border-amber-500/35 bg-amber-500/10 text-amber-300"
                              : "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                          }`}
                        >
                          <Cpu className="h-3 w-3" />
                          {isFallback ? "Deterministic Fallback Engine" : `Live AI (${m.analysis_mode})`}
                        </span>
                      </div>
                      <h2 className="font-display text-lg sm:text-xl font-bold text-white mt-1.5">
                        {m.lost_item.item_name} <span className="text-cyan-400 mx-1">↔</span> {m.found_item.item_name}
                      </h2>
                      <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                        <span>Workflow Stage {m.workflow_stage}/12</span>
                        <span>·</span>
                        <span
                          className={`font-semibold uppercase ${
                            m.is_verified_ownership ? "text-emerald-300" : "text-amber-300"
                          }`}
                        >
                          {m.is_verified_ownership ? "Ownership Verified" : "Unverified Similarity Match"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link to={`/detective?matchId=${m.id}`} className="btn-secondary text-xs">
                      <Bot className="h-4 w-4 text-cyan-400" /> Ask Detective AI
                    </Link>
                    <Link to={`/verification?matchId=${m.id}`} className="btn-primary text-xs">
                      <ShieldCheck className="h-4 w-4" /> Verify Ownership
                    </Link>
                  </div>
                </div>

                {/* Side-by-Side Comparison Studio */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[
                    { label: "LOST", item: m.lost_item, badge: "bg-rose-500/90 text-white" },
                    { label: "FOUND", item: m.found_item, badge: "bg-cyan-400/95 text-slate-950" },
                  ].map(({ label, item, badge }) => (
                    <div
                      key={label}
                      className="rounded-2xl bg-slate-950/80 border border-slate-800/90 p-3.5 flex flex-col sm:flex-row gap-4 group"
                    >
                      <div className="relative h-36 sm:h-28 sm:w-36 rounded-xl overflow-hidden border border-slate-700/70 shrink-0 bg-slate-900">
                        {item.image_path ? (
                          <img
                            src={item.image_path}
                            alt={item.item_name}
                            className="h-full w-full object-cover group-hover:scale-105 transition duration-500"
                          />
                        ) : (
                          <div
                            aria-label="No item photo uploaded"
                            className="h-full w-full flex items-center justify-center"
                          >
                            <ImageIcon className="h-7 w-7 text-slate-500" />
                          </div>
                        )}
                        <span className={`absolute top-2 left-2 rounded-md px-2 py-0.5 text-[10px] font-bold ${badge}`}>
                          {label}
                        </span>
                      </div>

                      <div className="min-w-0 space-y-1.5 flex-1">
                        <div className="font-semibold text-sm text-white truncate">{item.item_name}</div>
                        <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">{item.description}</p>
                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-300 pt-1">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3 text-cyan-400 shrink-0" /> {item.location_name}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3 text-purple-400 shrink-0" /> {item.event_date} {item.event_time}
                          </span>
                        </div>

                        {item.visual_analysis && (
                          <div className="mt-2 pt-2 border-t border-slate-800/80 space-y-1 text-[11px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(item.visual_analysis.colors || []).slice(0, 2).map((c) => (
                                <span
                                  key={c.name}
                                  className="inline-flex items-center gap-1 rounded-full bg-slate-900 border border-slate-700/80 px-2 py-0.5 text-[10px] text-slate-200"
                                >
                                  <span
                                    className="h-2 w-2 rounded-full"
                                    style={{ backgroundColor: c.hex }}
                                  />
                                  {c.name}
                                </span>
                              ))}
                              <span className="text-[10px] text-cyan-300 font-medium">
                                {item.visual_analysis.object_category}
                              </span>
                            </div>
                            <div className="text-slate-400 truncate" title={item.visual_analysis.shape}>
                              <span className="text-slate-500">Shape:</span> {item.visual_analysis.shape}
                            </div>
                            {item.visual_analysis.visual_characteristics?.[0] && (
                              <div className="text-slate-400 truncate">
                                <span className="text-slate-500">Cues:</span>{" "}
                                {item.visual_analysis.visual_characteristics.slice(0, 2).join(" · ")}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* 5-Signal Weight Bars */}
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                  {[
                    { label: "Visual (30%)", val: m.visual_score, icon: Eye, bar: "from-blue-600 to-blue-400" },
                    { label: "Semantic (25%)", val: m.semantic_score, icon: Sparkles, bar: "from-blue-500 to-sky-400" },
                    { label: "Features (15%)", val: m.feature_score, icon: Layers, bar: "from-sky-500 to-cyan-400" },
                    { label: `Geo (${m.distance_km}km) 15%`, val: m.location_score, icon: MapPin, bar: "from-cyan-500 to-teal-400" },
                    { label: `Time (${m.time_gap_hours}h) 15%`, val: m.time_score, icon: Clock, bar: "from-indigo-500 to-sky-400" },
                  ].map((p) => {
                    const Icon = p.icon;
                    return (
                      <div key={p.label} className="rounded-xl bg-[#050914] border border-blue-500/15 p-3 space-y-2">
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span className="flex items-center gap-1 truncate">
                            <Icon className="h-3 w-3 text-sky-400 shrink-0" />
                            <span className="truncate">{p.label}</span>
                          </span>
                          <span className="font-bold text-white ml-1 tabular-nums">{p.val}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-black/60 overflow-hidden">
                          <div className={`h-full rounded-full bg-gradient-to-r ${p.bar}`} style={{ width: `${p.val}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {m.conflicts?.length > 0 && (
                  <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-1.5">
                    <div className="text-xs font-semibold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5" /> Conflicting Signals
                    </div>
                    <ul className="space-y-1 text-xs text-amber-200 list-disc pl-4">
                      {m.conflicts.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Reasons */}
                <div className="rounded-2xl bg-slate-950/70 border border-slate-800/80 p-4 space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                    Why These Items May Match
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
                    {m.reasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>

                {/* Expandable 12-Stage Pipeline */}
                <div>
                  <button
                    onClick={() => setExpandedId(isExpanded ? null : m.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300 hover:text-cyan-200 transition"
                  >
                    {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    {isExpanded ? "Hide 12-Stage Agentic Workflow" : "Inspect 12-Stage Agentic Workflow"}
                  </button>
                  {isExpanded && (
                    <div className="mt-3 pt-3 border-t border-slate-800/80">
                      <WorkflowPipelineStepper stages={m.workflow_stages} />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
