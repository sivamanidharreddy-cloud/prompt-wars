import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, KeyRound, MapPin, PackageCheck, RefreshCw } from "lucide-react";
import { apiRequest } from "../api";
import { WorkflowPipelineStepper } from "../components/Charts";
import { useAuth } from "../context/AuthContext";

export default function RecoveryTrackingPage() {
  const { user } = useAuth();
  const [matches, setMatches] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const m = await apiRequest("/matches");
      setMatches(m);
      if (user) {
        const s = await apiRequest("/verification");
        setSessions(s);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [user]);

  const markRecovered = async (sessionId) => {
    await apiRequest(`/verification/${sessionId}/recover`, { method: "POST" });
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Recovery Pipeline Tracker</h1>
          <p className="text-sm text-slate-400 mt-1">
            Live 12-stage agentic workflow tracking from report submission to safe item handoff
          </p>
        </div>
        <button onClick={load} className="btn-secondary text-xs w-fit">
          <RefreshCw className="h-3.5 w-3.5" /> Refresh Status
        </button>
      </div>

      {loading ? (
        <div className="glass-card rounded-2xl p-8 text-center text-sm text-slate-400">Loading recovery pipeline...</div>
      ) : (
        <div className="space-y-5">
          {matches.map((m) => {
            const ver = sessions.find((s) => s.match_id === m.id);
            return (
              <div key={m.id} className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-bold text-cyan-400">CASE #{m.id}</span>
                      {m.is_demo && (
                        <span className="rounded bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold text-purple-200">
                          DEMO
                        </span>
                      )}
                      <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-200 uppercase">
                        Stage {m.workflow_stage}/12 · {m.status}
                      </span>
                    </div>
                    <h2 className="font-display text-lg font-bold text-white mt-1">
                      {m.lost_item.item_name} ↔ {m.found_item.item_name}
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {ver?.recovery_code && (
                      <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-mono font-bold text-emerald-300">
                        <KeyRound className="h-3.5 w-3.5" /> {ver.recovery_code}
                      </span>
                    )}
                    {ver?.status === "approved" && m.status !== "recovered" && (
                      <button onClick={() => markRecovered(ver.id)} className="btn-primary text-xs">
                        <PackageCheck className="h-4 w-4" /> Mark Recovered
                      </button>
                    )}
                    {m.status === "recovered" && (
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 px-3 py-1.5 text-xs font-bold text-emerald-300">
                        <CheckCircle2 className="h-4 w-4" /> Safely Recovered
                      </span>
                    )}
                    {!ver && (
                      <Link to={`/verification?matchId=${m.id}`} className="btn-secondary text-xs">
                        Open Verification
                      </Link>
                    )}
                  </div>
                </div>

                {ver?.recovery_location && (
                  <div className="text-xs text-slate-300 flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-cyan-400" /> Handoff Desk: {ver.recovery_location}
                  </div>
                )}

                <WorkflowPipelineStepper stages={m.workflow_stages} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
