import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, Cpu, Eye, ImagePlus, Lock, MapPin, Sparkles, UploadCloud } from "lucide-react";
import { apiRequest } from "../api";
import { useAuth } from "../context/AuthContext";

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

const LOCATION_PRESETS = [
  { name: "Central Library - 2nd Floor", lat: 37.7749, lon: -122.4194 },
  { name: "Student Union Cafeteria", lat: 37.7762, lon: -122.4178 },
  { name: "Science Building Atrium", lat: 37.7775, lon: -122.4210 },
  { name: "Engineering Hall", lat: 37.7782, lon: -122.4202 },
  { name: "Sports Complex Entrance", lat: 37.7731, lon: -122.4235 },
  { name: "Metro Station Concourse", lat: 37.7795, lon: -122.4148 },
];

export default function ReportForm({ reportType }) {
  const { user, refreshNotificationsCount } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isLost = reportType === "lost";

  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({
    item_name: "",
    category: "Electronics",
    description: "",
    event_date: today,
    event_time: "14:00",
    location_name: LOCATION_PRESETS[0].name,
    latitude: LOCATION_PRESETS[0].lat,
    longitude: LOCATION_PRESETS[0].lon,
    distinguishing_features: "",
    private_verification_clue: "",
  });

  useEffect(() => {
    const qCat = searchParams.get("category");
    const qLoc = searchParams.get("location");
    const qDesc = searchParams.get("desc");
    if (qCat || qLoc || qDesc) {
      setForm((prev) => ({
        ...prev,
        category: qCat && CATEGORIES.includes(qCat) ? qCat : prev.category,
        location_name: qLoc || prev.location_name,
        description: qDesc || prev.description,
      }));
    }
  }, [searchParams]);
  const [imageFile, setImageFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [visualAnalysis, setVisualAnalysis] = useState(null);
  const [analyzingImage, setAnalyzingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const runVisualInspection = async (file) => {
    if (!user) return;
    setAnalyzingImage(true);
    setVisualAnalysis(null);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const res = await apiRequest("/reports/analyze-image", { method: "POST", body: fd });
      setVisualAnalysis(res.visual_analysis || null);
    } catch {
      // keep silent if preview fails; server still validates on submit
    } finally {
      setAnalyzingImage(false);
    }
  };

  const handleLocationSelect = (e) => {
    const selected = LOCATION_PRESETS.find((p) => p.name === e.target.value);
    if (selected) {
      setForm((prev) => ({
        ...prev,
        location_name: selected.name,
        latitude: selected.lat,
        longitude: selected.lon,
      }));
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError("Image file must be under 5 MB.");
      return;
    }
    setError("");
    setImageFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    runVisualInspection(file);
  };

  const attachSampleAsset = async (assetPath, label) => {
    setError("");
    const res = await fetch(assetPath);
    const blob = await res.blob();
    const file = new File([blob], `${label}.png`, { type: "image/png" });
    setImageFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    runVisualInspection(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate("/auth");
      return;
    }
    if (!imageFile) {
      setError("Please upload an item photo (or attach a quick sample photo on the right) for visual AI matching.");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("report_type", reportType);
      Object.entries(form).forEach(([k, v]) => fd.append(k, String(v)));
      if (imageFile) {
        fd.append("image", imageFile);
      }
      const data = await apiRequest("/reports", { method: "POST", body: fd });
      setResult(data);
      await refreshNotificationsCount();
    } catch (err) {
      setError(err.message || "Failed to submit report.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="pill-aurora">
            {isLost ? "STAGE 1 • LOST ITEM INTAKE" : "STAGE 2 • FOUND ITEM INTAKE"}
          </span>
          <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold italic text-white">
            {isLost ? "Report a Lost Item" : "Report a Found Item"}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {isLost
              ? "Submit details and a reference photo. Our AI matching engine immediately scans all found reports."
              : "Log a discovered item securely. Keep one private detail sealed so Detective AI can verify the rightful owner."}
          </p>
        </div>
      </div>

      {!user && (
        <div className="glass-card rounded-2xl p-5 border border-amber-500/30 bg-amber-500/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="text-sm text-amber-200">
            Please sign in (or use 1-click Demo Login) to file reports and receive AI match alerts.
          </div>
          <Link to="/auth" className="btn-primary text-xs shrink-0">
            Sign In / Demo Mode
          </Link>
        </div>
      )}

      {result ? (
        <div className="glass-card rounded-2xl p-6 border border-emerald-500/40 space-y-5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-6 w-6 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                {isLost ? "Lost Report Logged" : "Found Report Logged"}: {result.report.item_name}
              </h2>
              <p className="text-sm text-slate-300 mt-1">
                Report #{result.report.id} stored securely. AI Matching Engine evaluated active counterparts and found{" "}
                <span className="font-bold text-cyan-300">{result.matches_found}</span> potential match(es).
              </p>
            </div>
          </div>

          {result.matches?.length > 0 && (
            <div className="space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                Immediate Matches Identified
              </div>
              {result.matches.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-cyan-500/30 bg-slate-900/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="font-semibold text-white">
                      Match #{m.id}: {m.lost_item.item_name} ↔ {m.found_item.item_name}
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                      Confidence: <span className="text-cyan-300 font-bold">{m.overall_confidence}%</span> • Visual{" "}
                      {m.visual_score}% · Semantic {m.semantic_score}% · Geo {m.location_score}% · Time {m.time_score}%
                    </div>
                  </div>
                  <Link to={`/verification?matchId=${m.id}`} className="btn-primary text-xs shrink-0">
                    Start Verification
                  </Link>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <Link to="/matches" className="btn-primary">
              <Sparkles className="h-4 w-4" /> View AI Matching Results
            </Link>
            <button
              type="button"
              onClick={() => {
                setResult(null);
                setImageFile(null);
                setPreviewUrl("");
              }}
              className="btn-secondary"
            >
              Submit Another Report
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 glass-card rounded-2xl p-6 space-y-5">
            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="rf-item-name" className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Item Name *
                </label>
                <input
                  id="rf-item-name"
                  type="text"
                  required
                  value={form.item_name}
                  onChange={(e) => setForm({ ...form, item_name: e.target.value })}
                  placeholder={isLost ? "e.g., Midnight iPhone 15 Pro" : "e.g., Dark Smartphone in Clear Case"}
                  className="input-dark"
                />
              </div>

              <div>
                <label htmlFor="rf-category" className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Category *
                </label>
                <select
                  id="rf-category"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="input-dark"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="rf-description" className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Detailed Description *
              </label>
              <textarea
                id="rf-description"
                rows={3}
                required
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Describe brand, model, color, size, material, and context..."
                className="input-dark"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="rf-date" className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Date *
                </label>
                <input
                  id="rf-date"
                  type="date"
                  required
                  value={form.event_date}
                  onChange={(e) => setForm({ ...form, event_date: e.target.value })}
                  className="input-dark"
                />
              </div>
              <div>
                <label htmlFor="rf-time" className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Approximate Time *
                </label>
                <input
                  id="rf-time"
                  type="time"
                  required
                  value={form.event_time}
                  onChange={(e) => setForm({ ...form, event_time: e.target.value })}
                  className="input-dark"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="rf-preset" className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Quick Zone Preset
                </label>
                <select id="rf-preset" onChange={handleLocationSelect} className="input-dark" defaultValue={LOCATION_PRESETS[0].name}>
                  {LOCATION_PRESETS.map((loc) => (
                    <option key={loc.name} value={loc.name}>
                      {loc.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="rf-location" className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Exact Location Name *
                </label>
                <div className="relative">
                  <MapPin className="h-4 w-4 text-cyan-400 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="rf-location"
                    type="text"
                    required
                    value={form.location_name}
                    onChange={(e) => setForm({ ...form, location_name: e.target.value })}
                    className="input-dark pl-11"
                  />
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="rf-features" className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Distinguishing Characteristics
              </label>
              <input
                id="rf-features"
                type="text"
                value={form.distinguishing_features}
                onChange={(e) => setForm({ ...form, distinguishing_features: e.target.value })}
                placeholder="e.g., Minor scratch near port, orange rubber tag, brown leather strap"
                className="input-dark"
              />
            </div>

            <div className="rounded-xl border border-purple-500/30 bg-purple-500/10 p-4 space-y-2">
              <label htmlFor="rf-clue" className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-purple-300">
                <Lock className="h-3.5 w-3.5" />
                Confidential Ownership Verification Clue (Never Shown Publicly)
              </label>
              <input
                id="rf-clue"
                type="text"
                value={form.private_verification_clue}
                onChange={(e) => setForm({ ...form, private_verification_clue: e.target.value })}
                placeholder="e.g., Lockscreen has a golden retriever photo; red carabiner inside front zipper"
                className="input-dark border-purple-500/30"
              />
              <p className="text-[11px] text-slate-400">
                Detective AI uses this hidden detail to formulate blind verification questions without exposing the answer.
              </p>
            </div>

            <div className="pt-2">
              <button type="submit" disabled={submitting} className="btn-primary w-full sm:w-auto px-8 py-3">
                {submitting ? "Running AI Matching Engine..." : isLost ? "Submit Lost Report" : "Submit Found Report"}
              </button>
            </div>
          </div>

          {/* Image Upload Panel */}
          <div className="glass-card rounded-2xl p-6 space-y-4 h-fit">
            <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
              <ImagePlus className="h-4 w-4 text-cyan-400" />
              Visual Evidence * (35% Weight)
            </h3>
            <p className="text-xs text-slate-400">
              Required: upload a PNG, JPG, or WEBP photo (max 5 MB). Our engine extracts visual hashes &amp; color distributions.
            </p>

            <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-700 hover:border-cyan-400/70 bg-slate-950/60 p-6 cursor-pointer transition min-h-[220px]">
              {previewUrl ? (
                <img src={previewUrl} alt="Item preview" className="max-h-52 rounded-xl object-contain" />
              ) : (
                <div className="text-center space-y-2">
                  <UploadCloud className="h-10 w-10 text-cyan-400 mx-auto" />
                  <div className="text-sm font-medium text-slate-200">Click to upload photo</div>
                  <div className="text-xs text-slate-500">PNG, JPG, WEBP up to 5 MB</div>
                </div>
              )}
              <input type="file" accept=".png,.jpg,.jpeg,.webp" onChange={handleFileChange} className="hidden" />
            </label>

            <div className="space-y-2 pt-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Quick Sample Photos (For Demo Testing)
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { label: "Phone", path: `/seed_assets/demo_${reportType}_smartphone.png` },
                  { label: "Backpack", path: `/seed_assets/demo_${reportType}_backpack.png` },
                  { label: "Watch", path: `/seed_assets/demo_${reportType}_watch.png` },
                ].map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => attachSampleAsset(s.path, s.label.toLowerCase())}
                    className="group rounded-xl border border-slate-700/80 bg-slate-950/80 p-1.5 text-center hover:border-cyan-400/70 transition"
                  >
                    <img
                      src={s.path}
                      alt={`Sample ${s.label}`}
                      className="h-12 w-full rounded-lg object-cover mb-1 opacity-85 group-hover:opacity-100 transition"
                    />
                    <span className="block text-[11px] font-medium text-slate-300 group-hover:text-cyan-300">
                      + {s.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {imageFile && (
              <div className="flex items-center justify-between text-xs text-slate-300 bg-slate-900/80 rounded-xl px-3 py-2">
                <span className="truncate">{imageFile.name}</span>
                <button
                  type="button"
                  onClick={() => {
                    setImageFile(null);
                    setPreviewUrl("");
                    setVisualAnalysis(null);
                  }}
                  className="text-rose-400 hover:underline ml-2"
                >
                  Remove
                </button>
              </div>
            )}

            {analyzingImage && (
              <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-3 text-xs text-cyan-300 flex items-center gap-2">
                <Eye className="h-4 w-4 animate-pulse shrink-0" />
                Extracting object category, colors, shape, and visual cues...
              </div>
            )}

            {visualAnalysis && (
              <div className="rounded-2xl border border-cyan-500/30 bg-slate-950/90 p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-cyan-300 flex items-center gap-1.5">
                    <Eye className="h-3.5 w-3.5" /> AI Image Understanding
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300">
                    <Cpu className="h-3 w-3 text-cyan-400" />
                    {visualAnalysis.analysis_source === "deterministic_cv_fallback"
                      ? "Deterministic CV"
                      : visualAnalysis.analysis_source}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-slate-900/80 p-2">
                    <div className="text-[10px] text-slate-400 uppercase">Category</div>
                    <div className="font-semibold text-white mt-0.5">{visualAnalysis.object_category}</div>
                  </div>
                  <div className="rounded-lg bg-slate-900/80 p-2">
                    <div className="text-[10px] text-slate-400 uppercase">Brand / Model</div>
                    <div className="font-medium text-slate-200 mt-0.5 truncate" title={visualAnalysis.brand_or_model}>
                      {visualAnalysis.brand_or_model}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="text-[10px] text-slate-400 uppercase mb-1">Detected Colors</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(visualAnalysis.colors || []).slice(0, 3).map((c) => (
                      <span
                        key={c.name}
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-200"
                      >
                        <span className="h-2.5 w-2.5 rounded-full border border-white/20" style={{ backgroundColor: c.hex }} />
                        {c.name} ({c.share_pct}%)
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] text-slate-400 uppercase">Shape</div>
                  <div className="text-slate-200 mt-0.5">{visualAnalysis.shape}</div>
                </div>

                <div>
                  <div className="text-[10px] text-slate-400 uppercase mb-1">Visual Characteristics</div>
                  <ul className="space-y-0.5 text-[11px] text-slate-300 list-disc pl-4">
                    {(visualAnalysis.visual_characteristics || []).map((ch, i) => (
                      <li key={i}>{ch}</li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      category: CATEGORIES.includes(visualAnalysis.object_category)
                        ? visualAnalysis.object_category
                        : prev.category,
                      distinguishing_features:
                        prev.distinguishing_features ||
                        `${visualAnalysis.primary_color}, ${visualAnalysis.shape}`,
                    }))
                  }
                  className="btn-secondary w-full text-[11px] py-1.5"
                >
                  <Sparkles className="h-3 w-3 text-cyan-400" /> Apply Detected Category &amp; Cues
                </button>
              </div>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
