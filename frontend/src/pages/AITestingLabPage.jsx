import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  History,
  Play,
  Sparkles,
  UploadCloud,
  XCircle,
} from "lucide-react";
import { apiRequest } from "../api";

export default function AITestingLabPage() {
  const [threshold, setThreshold] = useState(60);
  const [evalResult, setEvalResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [runningBench, setRunningBench] = useState(false);

  // Custom pair test sandbox
  const [customForm, setCustomForm] = useState({
    lost_description: "Midnight titanium iPhone in clear case with USB-C scratch",
    lost_category: "Electronics",
    lost_location: "Central Library",
    lost_features: "Clear MagSafe case, scratch near port",
    found_description: "Found dark titanium smartphone in clear case on library desk",
    found_category: "Electronics",
    found_location: "Central Library",
    found_features: "Minor scuff near port",
    expected_match: true,
  });
  const [lostImg, setLostImg] = useState(null);
  const [foundImg, setFoundImg] = useState(null);
  const [customResult, setCustomResult] = useState(null);
  const [runningCustom, setRunningCustom] = useState(false);

  const loadHistory = async () => {
    try {
      const h = await apiRequest("/ai-lab/history");
      setHistory(h);
    } catch {
      // ignore
    }
  };

  const runBenchmark = async (t = threshold) => {
    setRunningBench(true);
    try {
      const res = await apiRequest(`/ai-lab/evaluate?threshold=${t}`, { method: "POST" });
      setEvalResult(res);
      await loadHistory();
    } finally {
      setRunningBench(false);
    }
  };

  useEffect(() => {
    loadHistory();
    runBenchmark(60);
  }, []);

  const handleCustomCompare = async (e) => {
    e.preventDefault();
    setRunningCustom(true);
    try {
      const fd = new FormData();
      Object.entries(customForm).forEach(([k, v]) => fd.append(k, String(v)));
      fd.append("threshold", String(threshold));
      if (lostImg) fd.append("lost_image", lostImg);
      if (foundImg) fd.append("found_image", foundImg);
      const res = await apiRequest("/ai-lab/compare-custom", { method: "POST", body: fd });
      setCustomResult(res);
    } finally {
      setRunningCustom(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="glass-card rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-l-2 border-l-blue-500">
        <div>
          <span className="pill-aurora mb-2">ALP AI EVALUATION SUITE</span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold italic text-white flex items-center gap-2.5">
            <FlaskConical className="h-7 w-7 text-sky-400" /> AI Testing Laboratory
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Genuine Precision, Recall, F1 Score, False-Positive Analysis, and Custom Pair Sandbox backed by labelled test data.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2 text-xs">
            <label htmlFor="lab-threshold" className="text-slate-400 mr-2">Threshold:</label>
            <input
              id="lab-threshold"
              type="range"
              min={35}
              max={85}
              step={5}
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="align-middle accent-blue-500"
            />
            <span className="ml-2 font-mono font-bold text-blue-300">{threshold}%</span>
          </div>
          <button onClick={() => runBenchmark(threshold)} disabled={runningBench} className="btn-primary text-xs">
            <Play className="h-3.5 w-3.5" />
            {runningBench ? "Evaluating..." : "Run Labelled Benchmark"}
          </button>
        </div>
      </div>

      {/* Metrics & Confusion Matrix */}
      {evalResult && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: "Precision", val: `${evalResult.precision}%`, sub: `TP ${evalResult.tp} / (TP+FP ${evalResult.tp + evalResult.fp})` },
              { label: "Recall", val: `${evalResult.recall}%`, sub: `TP ${evalResult.tp} / (TP+FN ${evalResult.tp + evalResult.fn})` },
              { label: "F1 Score", val: `${evalResult.f1_score}%`, sub: `${evalResult.total_cases} labelled cases` },
              { label: "False Positives", val: evalResult.fp, sub: `TN ${evalResult.tn} · FN ${evalResult.fn}` },
            ].map((m) => (
              <div key={m.label} className="rounded-2xl border border-slate-800 bg-[#070b18] p-4 space-y-1">
                <div className="text-xs text-slate-400">{m.label}</div>
                <div className="font-display text-2xl sm:text-3xl font-bold text-white tabular-nums">{m.val}</div>
                <div className="text-[11px] text-slate-500">{m.sub}</div>
              </div>
            ))}
          </div>

          {/* Expected vs Predicted Table */}
          <div className="rounded-2xl border border-slate-800 bg-[#070b18] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-white">
                Expected vs Predicted Outcomes ({evalResult.analysis_mode})
              </h2>
              <span className="text-xs text-slate-400">Run #{evalResult.id} · Threshold {evalResult.threshold}%</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 uppercase">
                    <th className="py-2.5 pr-3">Case</th>
                    <th className="py-2.5 pr-3">Expected</th>
                    <th className="py-2.5 pr-3">Predicted</th>
                    <th className="py-2.5 pr-3">Confidence</th>
                    <th className="py-2.5 pr-3">Vis / Sem / Feat / Geo / Time</th>
                    <th className="py-2.5">Outcome &amp; Conflicts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {evalResult.cases.map((c) => (
                    <tr key={c.case_id} className="text-slate-200">
                      <td className="py-3 pr-3 font-medium">
                        <span className="text-blue-400 font-mono mr-1.5">{c.case_id}</span>
                        {c.title}
                      </td>
                      <td className="py-3 pr-3">{c.expected_match ? "Match" : "Non-Match"}</td>
                      <td className="py-3 pr-3">{c.predicted_match ? "Match" : "Non-Match"}</td>
                      <td className="py-3 pr-3 font-bold tabular-nums">{c.overall_confidence}%</td>
                      <td className="py-3 pr-3 font-mono text-[11px] text-slate-400">
                        {c.visual_score} / {c.semantic_score} / {c.feature_score} / {c.location_score} / {c.time_score}
                      </td>
                      <td className="py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold mr-2 ${
                            c.outcome === "TP" || c.outcome === "TN"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-rose-500/15 text-rose-300"
                          }`}
                        >
                          {c.outcome === "TP" || c.outcome === "TN" ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <XCircle className="h-3 w-3" />
                          )}
                          {c.outcome}
                        </span>
                        {c.conflicts?.length > 0 && (
                          <span className="text-[11px] text-amber-300">{c.conflicts[0]}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* False-Positive & Risk Analysis */}
          <div className="rounded-2xl border border-slate-800 bg-[#070b18] p-6 space-y-3">
            <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-400" /> False-Positive &amp; Hard-Negative Risk Analysis
            </h2>
            {evalResult.false_positives.length > 0 ? (
              <div className="space-y-2">
                {evalResult.false_positives.map((fpItem) => (
                  <div key={fpItem.case_id} className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
                    <strong>{fpItem.case_id} ({fpItem.score}%)</strong>: {fpItem.title} — {fpItem.conflicts.join(" ")}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-emerald-300">
                0 false positives at {evalResult.threshold}% threshold. Highest-scoring negative cases suppressed below threshold:
              </p>
            )}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
              {(evalResult.highest_risk_negatives || []).map((neg) => (
                <div key={neg.case_id} className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-blue-300">{neg.case_id}</span>
                    <span className="font-bold text-slate-200">{neg.overall_confidence}%</span>
                  </div>
                  <div className="text-slate-300 font-medium truncate">{neg.title}</div>
                  <div className="text-[11px] text-amber-300">{neg.conflicts?.[0] || "Low multi-signal overlap"}</div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Custom Pair Upload & Comparison Sandbox */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleCustomCompare} className="lg:col-span-7 rounded-2xl border border-slate-800 bg-[#070b18] p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-white">Custom Test Image &amp; Description Sandbox</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2.5 rounded-xl bg-slate-950/75 border border-slate-800 p-3.5">
              <div className="text-xs font-bold text-rose-300">Test Lost Input</div>
              <label className="flex items-center justify-center rounded-xl border border-dashed border-slate-700 p-3 text-xs text-slate-300 cursor-pointer hover:border-blue-400">
                <UploadCloud className="h-4 w-4 mr-2 text-blue-400" />
                {lostImg ? lostImg.name : "Upload Lost Image (Optional)"}
                <input type="file" accept=".png,.jpg,.jpeg,.webp" onChange={(e) => setLostImg(e.target.files?.[0] || null)} className="hidden" />
              </label>
              <input
                type="text"
                value={customForm.lost_category}
                onChange={(e) => setCustomForm({ ...customForm, lost_category: e.target.value })}
                placeholder="Category"
                className="input-dark text-xs"
              />
              <textarea
                rows={2}
                value={customForm.lost_description}
                onChange={(e) => setCustomForm({ ...customForm, lost_description: e.target.value })}
                className="input-dark text-xs"
              />
              <input
                type="text"
                value={customForm.lost_location}
                onChange={(e) => setCustomForm({ ...customForm, lost_location: e.target.value })}
                placeholder="Location"
                className="input-dark text-xs"
              />
            </div>

            <div className="space-y-2.5 rounded-xl bg-slate-950/75 border border-slate-800 p-3.5">
              <div className="text-xs font-bold text-blue-300">Test Found Input</div>
              <label className="flex items-center justify-center rounded-xl border border-dashed border-slate-700 p-3 text-xs text-slate-300 cursor-pointer hover:border-blue-400">
                <UploadCloud className="h-4 w-4 mr-2 text-blue-400" />
                {foundImg ? foundImg.name : "Upload Found Image (Optional)"}
                <input type="file" accept=".png,.jpg,.jpeg,.webp" onChange={(e) => setFoundImg(e.target.files?.[0] || null)} className="hidden" />
              </label>
              <input
                type="text"
                value={customForm.found_category}
                onChange={(e) => setCustomForm({ ...customForm, found_category: e.target.value })}
                placeholder="Category"
                className="input-dark text-xs"
              />
              <textarea
                rows={2}
                value={customForm.found_description}
                onChange={(e) => setCustomForm({ ...customForm, found_description: e.target.value })}
                className="input-dark text-xs"
              />
              <input
                type="text"
                value={customForm.found_location}
                onChange={(e) => setCustomForm({ ...customForm, found_location: e.target.value })}
                placeholder="Location"
                className="input-dark text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={customForm.expected_match}
                onChange={(e) => setCustomForm({ ...customForm, expected_match: e.target.checked })}
                className="rounded accent-blue-500"
              />
              Expected Outcome: Should Match
            </label>
            <button type="submit" disabled={runningCustom} className="btn-primary text-xs">
              <Sparkles className="h-3.5 w-3.5" />
              {runningCustom ? "Comparing..." : "Compare Custom Test Pair"}
            </button>
          </div>

          {customResult && (
            <div className="rounded-xl border border-blue-500/35 bg-slate-950/90 p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">
                  Predicted: {customResult.predicted_match ? "Match" : "Non-Match"} ({customResult.overall_confidence}%)
                </span>
                <span className={`font-bold ${customResult.correct ? "text-emerald-300" : "text-rose-300"}`}>
                  {customResult.correct ? "MATCHES EXPECTED" : "DIFFERS FROM EXPECTED"}
                </span>
              </div>
              <div className="text-slate-400">
                Visual {customResult.visual_score}% · Semantic {customResult.semantic_score}% · Features{" "}
                {customResult.feature_score}% · Geo {customResult.location_score}% · Time {customResult.time_score}%
              </div>
              {customResult.conflicts?.length > 0 && (
                <div className="text-amber-300">Conflicts: {customResult.conflicts.join(" ")}</div>
              )}
            </div>
          )}
        </form>

        {/* Persisted Test History */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-800 bg-[#070b18] p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
            <History className="h-4 w-4 text-purple-400" /> Evaluation Run History ({history.length})
          </h2>
          <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
            {history.map((h) => (
              <div key={h.id} className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">Run #{h.id} · Threshold {h.threshold}%</span>
                  <span className="font-mono font-bold text-blue-300">F1 {h.f1_score}%</span>
                </div>
                <div className="text-slate-400">
                  P {h.precision}% · R {h.recall}% · TP {h.tp} / FP {h.fp} / TN {h.tn} / FN {h.fn}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
