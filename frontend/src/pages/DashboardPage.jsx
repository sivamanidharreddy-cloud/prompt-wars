import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  Bell,
  Bot,
  CheckCircle2,
  Clock3,
  Compass,
  FilePlus2,
  FlaskConical,
  Image as ImageIcon,
  PackageCheck,
  SearchCheck,
  Sparkles,
} from "lucide-react";
import { apiRequest } from "../api";
import { CategoryAnalyticsChart, ConfidenceDistributionChart } from "../components/Charts";
import { useAuth } from "../context/AuthContext";

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [scope, setScope] = useState("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const qs = scope === "demo" ? "?is_demo=true" : scope === "live" ? "?is_demo=false" : "";
        const res = await apiRequest(`/analytics/dashboard${qs}`);
        if (active) setData(res);
        if (user) {
          const n = await apiRequest("/notifications");
          if (active) setNotifications(n.slice(0, 4));
        } else if (active) {
          setNotifications([]);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [scope, user]);

  const metrics = data?.metrics || {
    total_lost: 0,
    total_found: 0,
    potential_matches: 0,
    pending_verification: 0,
    recovered_items: 0,
  };

  const statCards = [
    {
      label: "Total Lost Items",
      value: metrics.total_lost,
      icon: SearchCheck,
      accent: "from-blue-600 to-indigo-500",
    },
    {
      label: "Total Found Items",
      value: metrics.total_found,
      icon: FilePlus2,
      accent: "from-sky-400 to-cyan-400",
    },
    {
      label: "Potential Matches",
      value: metrics.potential_matches,
      icon: Sparkles,
      accent: "from-blue-500 via-sky-400 to-cyan-300",
    },
    {
      label: "Pending Verification",
      value: metrics.pending_verification,
      icon: Clock3,
      accent: "from-blue-400 to-sky-500",
    },
    {
      label: "Recovered Items",
      value: metrics.recovered_items,
      icon: PackageCheck,
      accent: "from-emerald-400 to-cyan-400",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Command Center Hero Strip */}
      <div className="glass-card rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border border-blue-500/20 border-l-2 border-l-blue-500">
        <div>
          <span className="pill-aurora mb-2">FORENSIC COMMAND CENTER</span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold italic text-white">Intelligence Dashboard</h1>
          <p className="text-sm text-slate-400 mt-1">
            Live database metrics · <span className="text-slate-200 font-medium">{data?.live_report_count ?? 0}</span>{" "}
            live report(s) &amp; <span className="text-sky-300 font-medium">{data?.demo_report_count ?? 0}</span> demo
            report(s)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl bg-[#02040a] border border-blue-500/20 p-1 text-xs">
            {[
              { id: "all", label: "All Data" },
              { id: "live", label: "Live Only" },
              { id: "demo", label: "Demo Only" },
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

          <Link to="/discovery" className="btn-primary text-xs">
            <Compass className="h-3.5 w-3.5" /> AI Discovery
          </Link>
          <Link to="/report-lost" className="btn-secondary text-xs">
            + Report Lost
          </Link>
          <Link to="/report-found" className="btn-secondary text-xs">
            + Report Found
          </Link>
          <Link to="/ai-lab" className="btn-secondary text-xs">
            <FlaskConical className="h-3.5 w-3.5 text-purple-300" /> AI Lab
          </Link>
          <Link to="/notifications" className="btn-secondary text-xs">
            <Bell className="h-3.5 w-3.5 text-blue-300" /> Alerts ({metrics.unread_notifications ?? 0})
          </Link>
        </div>
      </div>

      {/* 5 Live KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {statCards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="glass-card glass-card-hover rounded-2xl overflow-hidden">
              <div className={`h-1 w-full bg-gradient-to-r ${c.accent}`} />
              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="icon-orb h-9 w-9">
                    <Icon className="h-4 w-4" />
                  </div>
                  <Activity className="h-3.5 w-3.5 text-slate-600" />
                </div>
                <div>
                  <div className="font-display text-2xl sm:text-3xl font-bold text-white tabular-nums">
                    {loading ? "—" : c.value}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">{c.label}</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card rounded-2xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-bold text-white">Category Analytics</h2>
            <p className="text-xs text-slate-400">Lost vs Found breakdown across active categories</p>
          </div>
          <CategoryAnalyticsChart categories={data?.categories || []} />
        </div>

        <div className="glass-card rounded-2xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-bold text-white">Match Confidence Distribution</h2>
            <p className="text-xs text-slate-400">Hover bars to inspect match score buckets</p>
          </div>
          <ConfidenceDistributionChart buckets={data?.confidence_distribution || []} />
        </div>
      </div>

      {/* Recent Reports & Top Match Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-white">Recent Item Reports</h2>
            <Link to="/report-lost" className="text-xs font-semibold text-cyan-400 hover:text-cyan-300 flex items-center gap-1">
              New Report <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="space-y-3">
            {(data?.recent_reports || []).map((r) => (
              <div
                key={r.id}
                className="flex items-center gap-3.5 rounded-xl bg-slate-950/75 border border-slate-800/80 hover:border-slate-700 p-3 transition"
              >
                {r.image_path ? (
                  <img
                    src={r.image_path}
                    alt={r.item_name}
                    className="h-14 w-16 rounded-xl object-cover border border-slate-700/70 shrink-0"
                  />
                ) : (
                  <div
                    aria-label="No item photo uploaded"
                    className="h-14 w-16 rounded-xl border border-slate-700/70 bg-slate-900 flex items-center justify-center shrink-0"
                  >
                    <ImageIcon className="h-5 w-5 text-slate-500" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-white truncate">{r.item_name}</span>
                    {r.is_demo && (
                      <span className="rounded bg-purple-500/20 border border-purple-500/30 px-1.5 py-0.5 text-[10px] font-bold text-purple-300">
                        DEMO
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 truncate mt-0.5">
                    {r.location_name} · {r.event_date}
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                    r.report_type === "lost"
                      ? "bg-rose-500/15 text-rose-300 border border-rose-500/25"
                      : "bg-cyan-500/15 text-cyan-300 border border-cyan-500/25"
                  }`}
                >
                  {r.report_type}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-white">Match Activity</h2>
            <Link to="/matches" className="text-xs font-semibold text-cyan-400 hover:text-cyan-300 flex items-center gap-1">
              All Matches <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="space-y-3">
            {(data?.top_matches || []).map((m) => (
              <div
                key={m.id}
                className="rounded-xl bg-slate-950/75 border border-slate-800/80 hover:border-cyan-500/30 p-3.5 flex items-center justify-between gap-3 transition"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-white truncate">
                      #{m.id}: {m.lost_item.item_name}
                    </span>
                    {m.is_demo && (
                      <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[10px] font-bold text-purple-300">
                        DEMO
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Stage {m.workflow_stage}/12 · <span className="text-slate-200 uppercase">{m.status}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="rounded-lg bg-cyan-500/15 border border-cyan-500/35 px-2.5 py-1 text-xs font-bold text-cyan-300 tabular-nums">
                    {m.overall_confidence}%
                  </span>
                  <Link to={`/verification?matchId=${m.id}`} className="btn-secondary text-xs py-1.5 px-3">
                    <CheckCircle2 className="h-3.5 w-3.5 text-cyan-400" /> Verify
                  </Link>
                </div>
              </div>
            ))}
          </div>

          <Link to="/detective" className="btn-secondary w-full text-xs">
            <Bot className="h-4 w-4 text-cyan-400" /> Ask Detective AI About Active Cases
          </Link>
        </div>
      </div>

      {/* Live Notifications Feed */}
      <div className="glass-card rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
            <Bell className="h-4 w-4 text-blue-400" /> Recent Notifications
          </h2>
          <Link to="/notifications" className="text-xs font-semibold text-blue-300 hover:underline flex items-center gap-1">
            Notifications Center <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        {!user ? (
          <p className="text-xs text-slate-400">
            Sign in (or use Demo Mode) to view personalized match and verification notifications.
          </p>
        ) : notifications.length === 0 ? (
          <p className="text-xs text-slate-400">No alerts yet. Submit a report to trigger automated matching alerts.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`rounded-xl border p-3.5 text-xs space-y-1 ${
                  n.is_read ? "border-slate-800 bg-slate-950/60" : "border-blue-500/40 bg-blue-500/10"
                }`}
              >
                <div className="font-semibold text-white">{n.title}</div>
                <p className="text-slate-300 line-clamp-2">{n.message}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
