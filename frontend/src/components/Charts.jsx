import React, { useState } from "react";
import { CheckCircle2, Clock, Sparkles } from "lucide-react";

export function CategoryAnalyticsChart({ categories = [] }) {
  const [hovered, setHovered] = useState(null);

  if (!categories.length) {
    return (
      <div className="flex h-48 items-center justify-center text-sm text-slate-500">
        No category data available yet.
      </div>
    );
  }
  const maxVal = Math.max(...categories.map((c) => Math.max(c.lost, c.found)), 1);

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-end gap-4 text-[11px] text-slate-400 pb-1">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-r from-blue-600 to-indigo-500" /> Lost
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-r from-sky-400 to-cyan-300" /> Found
        </span>
      </div>

      {categories.map((cat) => {
        const lostPct = Math.round((cat.lost / maxVal) * 100);
        const foundPct = Math.round((cat.found / maxVal) * 100);
        const isHot = hovered === cat.category;
        return (
          <div
            key={cat.category}
            onMouseEnter={() => setHovered(cat.category)}
            onMouseLeave={() => setHovered(null)}
            className={`rounded-xl p-2.5 border transition ${
              isHot ? "bg-[#0a1428] border-blue-400/50" : "bg-[#050914] border-blue-500/15"
            }`}
          >
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-semibold text-slate-100">{cat.category}</span>
              <span className="text-slate-400 tabular-nums">
                <span className="text-blue-400 font-semibold">{cat.lost} lost</span>
                <span className="mx-1.5 text-slate-600">•</span>
                <span className="text-cyan-300 font-semibold">{cat.found} found</span>
              </span>
            </div>
            <div className="space-y-1.5">
              <div className="h-2 w-full overflow-hidden rounded-full bg-black/60">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-600 to-indigo-500 transition-all duration-500"
                  style={{ width: `${Math.max(lostPct, cat.lost ? 8 : 0)}%` }}
                />
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-black/60">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-400 to-cyan-300 transition-all duration-500"
                  style={{ width: `${Math.max(foundPct, cat.found ? 8 : 0)}%` }}
                />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ConfidenceDistributionChart({ buckets = [] }) {
  const [activeIdx, setActiveIdx] = useState(null);
  const maxCount = Math.max(...buckets.map((b) => b.count), 1);
  const colors = [
    { bar: "from-cyan-400 to-sky-400", text: "text-cyan-300" },
    { bar: "from-sky-400 to-blue-500", text: "text-sky-300" },
    { bar: "from-blue-500 to-blue-700", text: "text-blue-300" },
    { bar: "from-blue-700 to-slate-600", text: "text-slate-300" },
  ];

  return (
    <div className="flex h-52 items-end justify-between gap-3 pt-6">
      {buckets.map((bucket, idx) => {
        const heightPct = Math.round((bucket.count / maxCount) * 100);
        const palette = colors[idx % colors.length];
        const isActive = activeIdx === idx;
        return (
          <div
            key={bucket.range}
            onMouseEnter={() => setActiveIdx(idx)}
            onMouseLeave={() => setActiveIdx(null)}
            className="flex flex-1 flex-col items-center gap-2 h-full justify-end cursor-default"
          >
            <span
              className={`rounded-md px-2 py-0.5 text-xs font-bold tabular-nums transition ${
                isActive ? `bg-[#0a1428] ${palette.text} scale-110` : "text-slate-300"
              }`}
            >
              {bucket.count}
            </span>
            <div
              className={`w-full max-w-[58px] flex-1 flex items-end rounded-2xl bg-[#050914] border p-1.5 transition ${
                isActive ? "border-blue-400/60" : "border-blue-500/15"
              }`}
            >
              <div
                className={`w-full rounded-xl bg-gradient-to-t ${palette.bar} transition-all duration-500`}
                style={{ height: `${Math.max(heightPct, bucket.count > 0 ? 20 : 6)}%` }}
              />
            </div>
            <span className="text-[11px] font-semibold text-slate-400">{bucket.range}</span>
          </div>
        );
      })}
    </div>
  );
}

export function ScoreRing({ score, size = 72 }) {
  const radius = (size - 10) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, score)) / 100) * circumference;
  const strokeColor = score >= 80 ? "#38bdf8" : score >= 60 ? "#3b82f6" : "#60a5fa";

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90 drop-shadow-[0_0_8px_rgba(56,189,248,0.35)]">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="rgba(59,130,246,0.16)"
          strokeWidth="6"
          fill="transparent"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={strokeColor}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          fill="transparent"
        />
      </svg>
      <div className="absolute flex flex-col items-center leading-none">
        <span className="text-sm font-bold text-white tabular-nums">{Math.round(score)}%</span>
      </div>
    </div>
  );
}

export function WorkflowPipelineStepper({ stages = [] }) {
  if (!stages.length) return null;

  const doneCount = stages.filter((s) => s.status === "completed").length;
  const pct = Math.round((doneCount / stages.length) * 100);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-300">Pipeline Progress</span>
        <span className="font-mono text-sky-300 font-bold">{doneCount}/{stages.length} Stages ({pct}%)</span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-black/70 overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-blue-600 via-sky-400 to-cyan-300 transition-all duration-500"
          style={{ width: `${Math.max(pct, 8)}%` }}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
        {stages.map((st) => {
          const isDone = st.status === "completed";
          const isCurrent = st.status === "current";
          return (
            <div
              key={st.stage_number}
              className={`rounded-xl border p-3 text-xs transition ${
                isDone
                  ? "border-emerald-500/40 bg-emerald-500/10"
                  : isCurrent
                  ? "border-sky-400/60 bg-blue-600/15"
                  : "border-blue-500/15 bg-[#050914] opacity-60"
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                  Stage {st.stage_number}
                </span>
                {isDone ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ) : isCurrent ? (
                  <Sparkles className="h-3.5 w-3.5 text-sky-400 animate-pulse" />
                ) : (
                  <Clock className="h-3.5 w-3.5 text-slate-500" />
                )}
              </div>
              <div className="font-semibold text-slate-100 leading-tight">{st.stage_name}</div>
              {st.details && <p className="mt-1 text-[11px] text-slate-400 line-clamp-2">{st.details}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
