import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, RefreshCw, RotateCcw, ShieldAlert, Users, XCircle } from "lucide-react";
import { apiRequest } from "../api";
import { useAuth } from "../context/AuthContext";

export default function AdminDashboardPage() {
  const { user, refreshNotificationsCount } = useAuth();
  const [overview, setOverview] = useState(null);
  const [notes, setNotes] = useState({});
  const [locations, setLocations] = useState({});
  const [statusMsg, setStatusMsg] = useState("");
  const [error, setError] = useState("");

  const load = async () => {
    if (!user || user.role !== "admin") return;
    try {
      const data = await apiRequest("/admin/overview");
      setOverview(data);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    load();
  }, [user]);

  const handleReview = async (sessionId, decision) => {
    setError("");
    setStatusMsg("");
    try {
      const res = await apiRequest(`/verification/${sessionId}/review`, {
        method: "POST",
        body: JSON.stringify({
          decision,
          reviewer_notes: notes[sessionId] || (decision === "approve" ? "Verified against sealed clue." : "Insufficient proof."),
          recovery_location: locations[sessionId] || "Central Security Desk - Building A",
        }),
      });
      setStatusMsg(
        decision === "approve"
          ? `Approved session #${sessionId}. Recovery code issued: ${res.recovery_code}`
          : `Rejected session #${sessionId}.`
      );
      await load();
      await refreshNotificationsCount();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleResetDemo = async () => {
    await apiRequest("/demo/reset", { method: "POST" });
    setStatusMsg("Demo dataset reset to clean presentation state.");
    await load();
  };

  if (!user || user.role !== "admin") {
    return (
      <div className="glass-card rounded-2xl p-8 text-center space-y-4">
        <ShieldAlert className="h-10 w-10 text-amber-400 mx-auto" />
        <h1 className="font-display text-xl font-bold text-white">Administrator Access Required</h1>
        <p className="text-sm text-slate-400">
          Sign in with an administrator account (or click Demo Admin on the Auth page) to review escalated ownership claims.
        </p>
        <Link to="/auth" className="btn-primary">Go to Sign In</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="pill-aurora mb-2">HUMAN-IN-THE-LOOP REVIEW</span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold italic text-white flex items-center gap-2.5">
            <ShieldAlert className="h-7 w-7 text-sky-400" /> Admin Verification &amp; Operations Console
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Stage 10 Human Review Queue · Escalated cases require explicit confirmation before releasing recovery codes
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button onClick={load} className="btn-secondary text-xs">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          <button onClick={handleResetDemo} className="btn-secondary text-xs border-purple-500/40 text-purple-300">
            <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-300">
          {statusMsg}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-300">{error}</div>
      )}

      {/* Verification Review Queue */}
      <div className="glass-card rounded-2xl p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-white">
          Ownership Verification Queue ({overview?.verifications?.length || 0})
        </h2>

        {!overview?.verifications?.length ? (
          <p className="text-sm text-slate-400">No verification sessions submitted yet.</p>
        ) : (
          <div className="space-y-4">
            {overview.verifications.map((v) => (
              <div key={v.id} className="rounded-2xl bg-slate-950/80 border border-slate-800 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-cyan-400">
                      SESSION #{v.id} · MATCH #{v.match_id} · CLAIMANT: {v.claimant_name}
                    </div>
                    <div className="text-sm text-slate-300 mt-1">
                      Advisory AI Alignment: <span className="font-bold text-white">{v.ai_assessment_score}%</span> ·{" "}
                      Status: <span className="font-bold uppercase text-amber-300">{v.status}</span>
                    </div>
                  </div>
                  {v.recovery_code && (
                    <span className="rounded-xl bg-emerald-500/15 border border-emerald-500/35 px-3 py-1 font-mono text-xs font-bold text-emerald-300">
                      Code: {v.recovery_code}
                    </span>
                  )}
                </div>

                <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 text-xs text-slate-300">
                  {v.ai_assessment_summary}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {v.questions.map((q) => (
                    <div key={q.id} className="rounded-xl bg-slate-900/60 border border-slate-800 p-3 space-y-1">
                      <div className="text-[11px] font-semibold text-slate-400">{q.question}</div>
                      <div className="text-xs text-white">{v.claimant_answers?.[q.id] || "—"}</div>
                    </div>
                  ))}
                </div>

                {v.status === "submitted_for_review" && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-800 items-end">
                    <div>
                      <label htmlFor={`desk-${v.id}`} className="block text-[11px] text-slate-400 mb-1">Recovery Desk Location</label>
                      <input
                        id={`desk-${v.id}`}
                        type="text"
                        value={locations[v.id] ?? "Central Security Desk - Building A"}
                        onChange={(e) => setLocations((p) => ({ ...p, [v.id]: e.target.value }))}
                        className="input-dark text-xs py-2"
                      />
                    </div>
                    <div>
                      <label htmlFor={`notes-${v.id}`} className="block text-[11px] text-slate-400 mb-1">Reviewer Notes</label>
                      <input
                        id={`notes-${v.id}`}
                        type="text"
                        value={notes[v.id] ?? ""}
                        onChange={(e) => setNotes((p) => ({ ...p, [v.id]: e.target.value }))}
                        placeholder="Reason for approval/rejection..."
                        className="input-dark text-xs py-2"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleReview(v.id, "approve")}
                        className="btn-primary flex-1 text-xs py-2"
                      >
                        <CheckCircle2 className="h-4 w-4" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReview(v.id, "reject")}
                        className="btn-secondary flex-1 text-xs py-2 border-rose-500/40 text-rose-300"
                      >
                        <XCircle className="h-4 w-4" /> Reject
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Registered Users Table */}
      <div className="glass-card rounded-2xl p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
          <Users className="h-5 w-5 text-cyan-400" /> Registered Accounts ({overview?.users?.length || 0})
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 uppercase">
                <th className="py-2.5 pr-4">Name</th>
                <th className="py-2.5 pr-4">Email</th>
                <th className="py-2.5 pr-4">Role</th>
                <th className="py-2.5 pr-4">Zone</th>
                <th className="py-2.5">Type</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {(overview?.users || []).map((u) => (
                <tr key={u.id} className="text-slate-200">
                  <td className="py-2.5 pr-4 font-medium">{u.full_name}</td>
                  <td className="py-2.5 pr-4 text-slate-400">{u.email}</td>
                  <td className="py-2.5 pr-4 uppercase">{u.role}</td>
                  <td className="py-2.5 pr-4">{u.campus_zone}</td>
                  <td className="py-2.5">{u.is_demo ? "DEMO" : "LIVE"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
