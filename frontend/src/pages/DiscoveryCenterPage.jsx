import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Compass,
  Cpu,
  Eye,
  MapPin,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { apiRequest } from "../api";
import { ScoreRing } from "../components/Charts";

const CATEGORIES = [
  "Electronics",
  "Bags & Luggage",
  "Accessories & Watches",
  "Wallets & IDs",
  "Keys",
  "Books & Documents",
  "Clothing",
  "Other",
];

export default function DiscoveryCenterPage() {
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({
    item_name: "",
    description: "",
    category: "Electronics",
    event_date: today,
    location_name: "Central Library",
    distinguishing_features: "",
  });
  const [imageFile, setImageFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [results, setResults] = useState(null);

  const attachSample = async (path, label) => {
    const res = await fetch(path);
    const blob = await res.blob();
    const file = new File([blob], `${label}.png`, { type: "image/png" });
    setImageFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleDiscovery = async (e) => {
    e.preventDefault();
    setError("");
    setRunning(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, String(v)));
      if (imageFile) fd.append("image", imageFile);
      const data = await apiRequest("/discovery/search", { method: "POST", body: fd });
      setResults(data);
    } catch (err) {
      setError(err.message || "AI discovery failed.");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="glass-card rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-l-2 border-l-blue-500">
        <div>
          <span className="pill-aurora mb-2">ALP AI DISCOVERY CENTER</span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold italic text-white flex items-center gap-2.5">
            <Compass className="h-7 w-7 text-sky-400" /> Visual &amp; Semantic Item Discovery
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Scan active found inventory with image understanding, conflict detection, and explainable ranking before filing.
          </p>
        </div>
        <Link to="/report-lost" className="btn-secondary text-xs w-fit">
          File Official Lost Report <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Query Input Panel */}
        <form onSubmit={handleDiscovery} className="lg:col-span-5 rounded-2xl border border-slate-800 bg-[#070b18] p-6 space-y-4 h-fit">
          <h2 className="font-display text-base font-bold text-white">Discovery Query</h2>
          {error && (
            <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="disc-photo" className="block text-xs font-semibold text-slate-400 mb-1.5">
              Reference Image (Optional but Recommended)
            </label>
            <label
              htmlFor="disc-photo"
              className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-700 hover:border-blue-400/70 bg-slate-950/70 p-4 cursor-pointer transition min-h-[140px]"
            >
              {previewUrl ? (
                <img src={previewUrl} alt="Discovery query preview" className="max-h-36 rounded-xl object-contain" />
              ) : (
                <div className="text-center space-y-1">
                  <UploadCloud className="h-8 w-8 text-blue-400 mx-auto" />
                  <div className="text-xs font-medium text-slate-200">Upload reference photo</div>
                </div>
              )}
              <input
                id="disc-photo"
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setImageFile(f);
                    setPreviewUrl(URL.createObjectURL(f));
                  }
                }}
                className="hidden"
              />
            </label>
            <div className="grid grid-cols-3 gap-2 mt-2">
              {[
                { label: "Phone", path: "/seed_assets/demo_lost_smartphone.png" },
                { label: "Backpack", path: "/seed_assets/demo_lost_backpack.png" },
                { label: "Watch", path: "/seed_assets/demo_lost_watch.png" },
              ].map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => attachSample(s.path, s.label.toLowerCase())}
                  className="rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-[11px] text-slate-300 hover:border-blue-400/60"
                >
                  + Sample {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="disc-name" className="block text-xs font-medium text-slate-400 mb-1">Item Name</label>
              <input
                id="disc-name"
                type="text"
                value={form.item_name}
                onChange={(e) => setForm({ ...form, item_name: e.target.value })}
                placeholder="e.g., Navy Backpack"
                className="input-dark"
              />
            </div>
            <div>
              <label htmlFor="disc-cat" className="block text-xs font-medium text-slate-400 mb-1">Category</label>
              <select
                id="disc-cat"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="input-dark"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="disc-desc" className="block text-xs font-medium text-slate-400 mb-1">
              Lost Item Description *
            </label>
            <textarea
              id="disc-desc"
              rows={3}
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Describe color, material, model, and context..."
              className="input-dark"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="disc-date" className="block text-xs font-medium text-slate-400 mb-1">Approximate Date</label>
              <input
                id="disc-date"
                type="date"
                value={form.event_date}
                onChange={(e) => setForm({ ...form, event_date: e.target.value })}
                className="input-dark"
              />
            </div>
            <div>
              <label htmlFor="disc-loc" className="block text-xs font-medium text-slate-400 mb-1">Location</label>
              <div className="relative">
                <MapPin className="h-4 w-4 text-blue-400 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="disc-loc"
                  type="text"
                  value={form.location_name}
                  onChange={(e) => setForm({ ...form, location_name: e.target.value })}
                  className="input-dark pl-11"
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="disc-feat" className="block text-xs font-medium text-slate-400 mb-1">
              Distinguishing Characteristics
            </label>
            <input
              id="disc-feat"
              type="text"
              value={form.distinguishing_features}
              onChange={(e) => setForm({ ...form, distinguishing_features: e.target.value })}
              placeholder="e.g., Orange tag, silver zipper, hairline scratch"
              className="input-dark"
            />
          </div>

          <button type="submit" disabled={running} className="btn-primary w-full py-3">
            <Sparkles className="h-4 w-4" />
            {running ? "Running ALP AI Discovery..." : "Start AI Discovery"}
          </button>
        </form>

        {/* Results Panel */}
        <div className="lg:col-span-7 space-y-5">
          {!results ? (
            <div className="rounded-2xl border border-slate-800 bg-[#070b18] p-10 text-center space-y-3">
              <Compass className="h-10 w-10 text-purple-400 mx-auto" />
              <h2 className="font-display text-lg font-bold text-white">Ready to Scan Found Inventory</h2>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Enter your item description and optional photo to inspect AI object understanding, ranked similarity
                candidates, and any conflicting metadata before filing.
              </p>
            </div>
          ) : (
            <>
              {/* Processing Status */}
              <div className="rounded-2xl border border-slate-800 bg-[#070b18] p-5 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold uppercase tracking-wider text-blue-400">AI Processing Status</span>
                  <span className="text-slate-400">{results.total_candidates_scanned} found item(s) evaluated</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {results.processing_steps.map((st) => (
                    <div key={st.step} className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5 text-xs">
                      <CheckCircle2
                        className={`h-3.5 w-3.5 mb-1 ${
                          st.status === "completed" ? "text-emerald-400" : "text-slate-500"
                        }`}
                      />
                      <div className="font-medium text-slate-200 leading-tight">{st.step}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Identified Object Characteristics */}
              {results.identified_characteristics && (
                <div className="rounded-2xl border border-blue-500/30 bg-[#070b18] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-white flex items-center gap-2">
                      <Eye className="h-4 w-4 text-blue-400" /> Identified Object Characteristics
                    </h2>
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 border border-slate-700 px-2.5 py-0.5 text-[10px] text-slate-300">
                      <Cpu className="h-3 w-3 text-blue-400" />
                      {results.identified_characteristics.analysis_source}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3">
                      <div className="text-[10px] text-slate-400 uppercase">Object Category</div>
                      <div className="font-semibold text-white mt-0.5">
                        {results.identified_characteristics.object_category}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3">
                      <div className="text-[10px] text-slate-400 uppercase">Shape</div>
                      <div className="text-slate-200 mt-0.5">{results.identified_characteristics.shape}</div>
                    </div>
                    <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3">
                      <div className="text-[10px] text-slate-400 uppercase">Brand / Model</div>
                      <div className="text-slate-300 mt-0.5">{results.identified_characteristics.brand_or_model}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(results.identified_characteristics.colors || []).slice(0, 3).map((c) => (
                      <span
                        key={c.name}
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-200"
                      >
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.hex }} />
                        {c.name} ({c.share_pct}%)
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Ranked Candidates */}
              <div className="space-y-4">
                {results.candidates.map((cand, idx) => (
                  <div key={cand.found_item.id} className="rounded-2xl border border-slate-800 bg-[#070b18] p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <ScoreRing score={cand.similarity_score} size={66} />
                        <img
                          src={cand.found_item.image_path}
                          alt={cand.found_item.item_name}
                          className="h-16 w-20 rounded-xl object-cover border border-slate-700 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-bold text-blue-300">CANDIDATE #{idx + 1}</span>
                            {cand.found_item.is_demo && (
                              <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[10px] font-bold text-purple-200">
                                DEMO
                              </span>
                            )}
                            <span className="rounded-full bg-slate-900 border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300">
                              Similarity Score Only · Unverified
                            </span>
                          </div>
                          <h3 className="font-display text-base font-bold text-white truncate mt-0.5">
                            {cand.found_item.item_name}
                          </h3>
                          <div className="text-xs text-slate-400">
                            {cand.found_item.location_name} · {cand.distance_km} km away · {cand.time_gap_hours}h gap
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-5 gap-2 text-center text-[11px]">
                      {[
                        { l: "Visual", v: cand.visual_score },
                        { l: "Semantic", v: cand.semantic_score },
                        { l: "Features", v: cand.feature_score },
                        { l: "Location", v: cand.location_score },
                        { l: "Time", v: cand.time_score },
                      ].map((s) => (
                        <div key={s.l} className="rounded-lg bg-slate-950/90 border border-slate-800 p-2">
                          <div className="text-slate-400">{s.l}</div>
                          <div className="font-bold text-white tabular-nums">{s.v}%</div>
                        </div>
                      ))}
                    </div>

                    {/* Matching Explanations */}
                    <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3 space-y-1">
                      <div className="text-[11px] font-semibold uppercase text-blue-300">Matching Explanations</div>
                      <ul className="list-disc pl-4 text-xs text-slate-300 space-y-0.5">
                        {cand.explanations.slice(0, 4).map((ex, i) => (
                          <li key={i}>{ex}</li>
                        ))}
                      </ul>
                    </div>

                    {/* Conflicting Information */}
                    {cand.conflicts?.length > 0 && (
                      <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 space-y-1">
                        <div className="text-[11px] font-semibold uppercase text-amber-300 flex items-center gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5" /> Conflicting Information Detected
                        </div>
                        <ul className="list-disc pl-4 text-xs text-amber-200 space-y-0.5">
                          {cand.conflicts.map((cf, i) => (
                            <li key={i}>{cf}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Recommended Next Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="text-xs text-slate-300">
                        <span className="text-slate-500">Recommended:</span> {cand.recommended_actions[0]}
                      </div>
                      <div className="flex gap-2">
                        <Link to="/detective" className="btn-secondary text-xs py-1.5 px-3">
                          <Bot className="h-3.5 w-3.5 text-blue-400" /> Ask Detective AI
                        </Link>
                        <Link to="/report-lost" className="btn-primary text-xs py-1.5 px-3">
                          File Lost Report
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
