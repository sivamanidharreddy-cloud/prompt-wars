import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Lock,
  PackageCheck,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { apiRequest } from "../api";
import { useAuth } from "../context/AuthContext";

export default function VerificationPage() {
  const { user, refreshNotificationsCount } = useAuth();
  const [searchParams] = useSearchParams();
  const preselectedMatchId = searchParams.get("matchId");

  const [matches, setMatches] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");

  const loadAll = async () => {
    setLoading(true);
    try {
      const mList = await apiRequest("/matches");
      setMatches(mList);
      if (user) {
        const sList = await apiRequest("/verification");
        setSessions(sList);
        if (preselectedMatchId) {
          const found = sList.find((s) => s.match_id === Number(preselectedMatchId));
          if (found) {
            setActiveSession(found);
            setAnswers(found.claimant_answers || {});
          }
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [user, preselectedMatchId]);

  const startVerification = async (matchId) => {
    if (!user) return;
    setError("");
    setBanner("");
    try {
      const session = await apiRequest(`/verification/${matchId}/start`, { method: "POST" });
      setActiveSession(session);
      setAnswers(session.claimant_answers || {});
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const submitAnswers = async (e) => {
    e.preventDefault();
    if (!activeSession) return;
    setSubmitting(true);
    setError("");
    try {
      const updated = await apiRequest(`/verification/${activeSession.match_id}/submit`, {
        method: "POST",
        body: JSON.stringify({ answers }),
      });
      setActiveSession(updated);
      setBanner(
        "Verification submitted! Detective AI calculated an advisory score and escalated to Stage 10 (Human/Admin Review)."
      );
      await loadAll();
      await refreshNotificationsCount();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkRecovered = async (sessionId) => {
    setError("");
    try {
      const updated = await apiRequest(`/verification/${sessionId}/recover`, { method: "POST" });
      setActiveSession(updated);
      setBanner("Item marked as RECOVERED (Stage 12 complete)!");
      await loadAll();
      await refreshNotificationsCount();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <span className="pill-aurora mb-2">STAGE 9–12 • BLIND VERIFICATION</span>
        <h1 className="font-display text-2xl sm:text-3xl font-bold italic text-white">Ownership Verification Center</h1>
        <p className="text-sm text-slate-400 mt-1">
          Blind private-clue questioning · Never reveals confidential answers · Mandatory human review before recovery
        </p>
      </div>

      {!user ? (
        <div className="glass-card rounded-2xl p-8 text-center space-y-4">
          <p className="text-slate-300">Please sign in to verify ownership of a matched item.</p>
          <Link to="/auth" className="btn-primary">Sign In / Demo Mode</Link>
        </div>
      ) : (
        <>
          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" /> {error}
            </div>
          )}
          {banner && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" /> {banner}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Match Selector */}
            <div className="lg:col-span-5 glass-card rounded-2xl p-5 space-y-4 h-fit">
              <h2 className="font-display text-base font-bold text-white">Matched Cases</h2>
              {loading ? (
                <div className="text-xs text-slate-400">Loading cases...</div>
              ) : (
                <div className="space-y-2.5">
                  {matches.map((m) => {
                    const existing = sessions.find((s) => s.match_id === m.id);
                    const isSelected = activeSession?.match_id === m.id;
                    return (
                      <div
                        key={m.id}
                        className={`rounded-xl border p-3.5 space-y-2 transition ${
                          isSelected
                            ? "border-cyan-400/60 bg-cyan-500/10"
                            : "border-slate-800 bg-slate-950/70"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-white truncate">
                            #{m.id}: {m.lost_item.item_name}
                          </span>
                          <span className="text-xs font-bold text-cyan-300">{m.overall_confidence}%</span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Stage {m.workflow_stage}/12 · {existing ? `Verification: ${existing.status}` : "Not started"}
                        </div>
                        <button
                          type="button"
                          onClick={() => startVerification(m.id)}
                          className="btn-secondary w-full text-xs py-1.5"
                        >
                          <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" />
                          {existing ? "Open Verification Session" : "Start Verification Questions"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Active Verification Workspace */}
            <div className="lg:col-span-7 glass-card rounded-2xl p-6 space-y-5">
              {!activeSession ? (
                <div className="py-16 text-center space-y-3">
                  <Lock className="h-10 w-10 text-purple-400 mx-auto" />
                  <h2 className="font-display text-lg font-bold text-white">Select a Match to Verify Ownership</h2>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Detective AI generates questions from private finder/owner clues without ever exposing confidential
                    answers.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                        Verification Session #{activeSession.id} · Match #{activeSession.match_id}
                      </span>
                      <h2 className="font-display text-xl font-bold text-white mt-0.5">
                        Status: <span className="uppercase text-cyan-300">{activeSession.status.replaceAll("_", " ")}</span>
                      </h2>
                    </div>
                    <span className="rounded-xl border border-purple-500/35 bg-purple-500/10 px-3 py-1.5 text-xs text-purple-200 flex items-center gap-1.5">
                      <ShieldAlert className="h-3.5 w-3.5" /> No Auto-Approval Policy
                    </span>
                  </div>

                  <form onSubmit={submitAnswers} className="space-y-4">
                    {activeSession.questions.map((q, idx) => (
                      <div key={q.id} className="rounded-xl bg-slate-950/75 border border-slate-800 p-4 space-y-2">
                        <label htmlFor={`ver-${q.id}`} className="block text-sm font-semibold text-white">
                          Q{idx + 1}. {q.question}
                        </label>
                        {q.hint && <p className="text-xs text-slate-400">{q.hint}</p>}
                        <textarea
                          id={`ver-${q.id}`}
                          rows={2}
                          required
                          disabled={activeSession.status === "approved"}
                          value={answers[q.id] || ""}
                          onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                          placeholder="Enter specific private details..."
                          className="input-dark"
                        />
                      </div>
                    ))}

                    {activeSession.status !== "approved" && (
                      <button type="submit" disabled={submitting} className="btn-primary">
                        {submitting ? "Evaluating Proof..." : "Submit Ownership Proof for Review"}
                      </button>
                    )}
                  </form>

                  {activeSession.ai_assessment_summary && (
                    <div className="rounded-xl border border-blue-500/35 bg-blue-500/10 p-4 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-blue-300">
                        <span>Detective AI Advisory Assessment</span>
                        <span>{activeSession.ai_assessment_score}% clue alignment</span>
                      </div>
                      <p className="text-xs text-slate-300">{activeSession.ai_assessment_summary}</p>
                      {activeSession.status === "submitted_for_review" && (
                        <p className="text-[11px] text-amber-300 pt-1">
                          Waiting for Stage 10 Admin/Finder confirmation in the{" "}
                          <Link to="/admin" className="underline font-semibold">Admin Console</Link>.
                        </p>
                      )}
                    </div>
                  )}

                  {activeSession.status === "approved" && (
                    <div className="rounded-2xl border-2 border-dashed border-emerald-400/50 bg-gradient-to-br from-emerald-500/15 via-slate-950/90 to-cyan-500/10 p-5 space-y-4 shadow-glow">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-emerald-300 font-display font-bold text-base">
                          <KeyRound className="h-5 w-5" /> Digital Safe Recovery Pass
                        </div>
                        <span className="rounded-full bg-emerald-400/20 border border-emerald-400/40 px-2.5 py-0.5 text-[10px] font-bold text-emerald-200 uppercase">
                          Stage 11 Ready
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-xl bg-slate-950/90 p-3.5 border border-emerald-500/35">
                          <div className="text-slate-400">Handoff Verification Code</div>
                          <div className="font-mono text-xl font-bold text-emerald-300 tracking-wider mt-0.5">
                            {activeSession.recovery_code}
                          </div>
                        </div>
                        <div className="rounded-xl bg-slate-950/90 p-3.5 border border-emerald-500/35">
                          <div className="text-slate-400">Authorized Pickup Desk</div>
                          <div className="font-semibold text-white mt-1.5">{activeSession.recovery_location}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleMarkRecovered(activeSession.id)}
                        className="btn-primary w-full sm:w-auto"
                      >
                        <PackageCheck className="h-4 w-4" /> Confirm Handoff &amp; Mark as Recovered (Stage 12)
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
