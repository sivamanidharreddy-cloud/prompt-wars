import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Cpu,
  Eye,
  FlaskConical,
  Lock,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { apiRequest } from "../api";
import { AlpLogo } from "../components/Layout";
import { useAuth } from "../context/AuthContext";

const HOW_IT_WORKS = [
  {
    step: "1",
    title: "Capture & Describe",
    desc: "Upload a photo and describe location, time, and distinguishing traits. ALP extracts colors, shape, and object traits automatically.",
  },
  {
    step: "2",
    title: "5-Signal AI Matching",
    desc: "Our matching engine evaluates visual similarity, semantic meaning, distinguishing marks, distance, and timeline compatibility while flagging conflicts.",
  },
  {
    step: "3",
    title: "Blind Verification & Recovery",
    desc: "Detective AI quizzes claimants using sealed private clues—never revealing answers—and human review issues a Safe Recovery Code.",
  },
];

export default function LandingPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [analytics, setAnalytics] = useState(null);
  const [featuredIdx, setFeaturedIdx] = useState(0);

  useEffect(() => {
    apiRequest("/analytics/dashboard")
      .then((res) => setAnalytics(res))
      .catch(() => {});
  }, []);

  const launchDemo = async (role = "user") => {
    try {
      if (role === "admin") {
        await login("admin@detective.ai", "AdminDetective2026!");
        navigate("/admin");
      } else {
        await login("alex.mercer@campus.edu", "Detective2026!");
        navigate("/dashboard");
      }
    } catch {
      navigate("/auth");
    }
  };

  const metrics = analytics?.metrics;
  const topMatches = analytics?.top_matches || [];
  const featured = topMatches[featuredIdx] || topMatches[0] || null;

  return (
    <div className="min-h-screen text-slate-100 bg-grid-pattern">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-blue-500/15 bg-[#02040a]/85 backdrop-blur-xl">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3">
            <AlpLogo size="sm" />
            <div className="flex items-baseline gap-2">
              <span className="font-display text-base font-bold italic tracking-wider text-white">
                AL<span className="text-sky-400">P</span>
              </span>
              <span className="hidden sm:inline text-[11px] font-medium text-slate-400">
                × AI Lost &amp; Found Detective
              </span>
            </div>
          </Link>

          <nav aria-label="Landing navigation" className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <Link to="/discovery" className="hover:text-sky-300 transition">AI Discovery</Link>
            <Link to="/matches" className="hover:text-sky-300 transition">Matches</Link>
            <Link to="/detective" className="hover:text-sky-300 transition">Detective AI</Link>
            <Link to="/ai-lab" className="hover:text-sky-300 transition">AI Testing Lab</Link>
            <Link to="/dashboard" className="hover:text-sky-300 transition">Dashboard</Link>
          </nav>

          <div className="flex items-center gap-2.5">
            {user ? (
              <Link to="/dashboard" className="btn-primary text-xs">
                Dashboard <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link to="/auth" className="btn-secondary text-xs">Sign In</Link>
                <button onClick={() => launchDemo("user")} className="btn-primary text-xs">
                  <Zap className="h-3.5 w-3.5" /> Demo Mode
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-14 pb-16 lg:pt-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <span className="pill-aurora">
              <Sparkles className="h-3 w-3" /> ALP · INTELLIGENT RECOVERY PLATFORM
            </span>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-bold italic tracking-tight text-white leading-[1.07]">
              Lost Something?{" "}
              <span className="bg-gradient-to-r from-blue-400 via-sky-400 to-cyan-300 bg-clip-text text-transparent">
                Let AI Find It.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-slate-300 max-w-xl leading-relaxed">
              An intelligent recovery platform that connects lost belongings with their rightful owners through image
              understanding, semantic AI and smart verification.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to="/discovery" className="btn-primary px-6 py-3">
                <Compass className="h-4 w-4" /> Start Finding
              </Link>
              <Link to="/report-found" className="btn-secondary px-6 py-3">
                Report Found Item
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => launchDemo("user")}
                className="inline-flex items-center gap-2 rounded-full border border-blue-400/40 bg-[#070f21] px-4 py-2 text-xs font-semibold text-sky-300 hover:border-sky-300 transition"
              >
                <Zap className="h-3.5 w-3.5" /> Explore as Demo User
              </button>
              <button
                onClick={() => launchDemo("admin")}
                className="inline-flex items-center gap-2 rounded-full border border-blue-500/25 bg-[#060b16] px-4 py-2 text-xs font-medium text-slate-200 hover:border-blue-400/60 transition"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-blue-400" /> Admin Review Console
              </button>
            </div>
          </div>

          {/* Featured Live DB Matching Demonstration */}
          <div className="lg:col-span-6">
            <div className="gradient-frame">
              <div className="gradient-frame-inner p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-widest text-sky-300">
                      Featured Matching Demonstration
                    </div>
                    <div className="font-display text-lg font-bold text-white mt-0.5">
                      {featured ? `Case #${featured.id}: ${featured.lost_item.item_name}` : "Loading live demo case..."}
                    </div>
                  </div>
                  {topMatches.length > 1 && (
                    <div className="inline-flex rounded-xl bg-[#02040a] border border-blue-500/20 p-1 text-xs">
                      {topMatches.slice(0, 3).map((m, i) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setFeaturedIdx(i)}
                          className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                            featuredIdx === i
                              ? "bg-gradient-to-r from-blue-600 to-cyan-500 text-white"
                              : "text-slate-400 hover:text-white"
                          }`}
                        >
                          Case #{m.id}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {featured && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      {[
                        { tag: "LOST", item: featured.lost_item, cls: "bg-slate-950/90 text-rose-300 border border-rose-500/40" },
                        { tag: "FOUND", item: featured.found_item, cls: "bg-gradient-to-r from-blue-600 to-cyan-400 text-[#02040a]" },
                      ].map(({ tag, item, cls }) => (
                        <div key={tag} className="rounded-2xl overflow-hidden border border-blue-500/20 bg-[#030712]">
                          <div className="relative h-36 overflow-hidden">
                            <img src={item.image_path} alt={item.item_name} className="h-full w-full object-cover" />
                            <div className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-sky-400 to-transparent animate-scanline" />
                            <span className={`absolute top-2 left-2 rounded-md px-2 py-0.5 text-[10px] font-bold ${cls}`}>
                              {tag}
                            </span>
                          </div>
                          <div className="p-2.5">
                            <div className="text-xs font-semibold text-white truncate">{item.item_name}</div>
                            <div className="text-[10px] text-slate-400 truncate">{item.location_name}</div>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-5 gap-2">
                      {[
                        { label: "Visual", val: featured.visual_score },
                        { label: "Semantic", val: featured.semantic_score },
                        { label: "Features", val: featured.feature_score },
                        { label: "Location", val: featured.location_score },
                        { label: "Time", val: featured.time_score },
                      ].map((s) => (
                        <div key={s.label} className="rounded-xl bg-[#030712] border border-blue-500/15 p-2 text-center">
                          <div className="text-[10px] text-slate-400">{s.label}</div>
                          <div className="text-xs font-bold text-sky-300 mt-0.5 tabular-nums">{s.val}%</div>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#030712] border border-blue-500/15 px-4 py-3 text-xs">
                      <div>
                        <span className="text-slate-400">Similarity Confidence:</span>{" "}
                        <strong className="text-white">{featured.overall_confidence}%</strong>{" "}
                        <span className="text-slate-500">
                          ({featured.is_verified_ownership ? "Verified" : "Unverified Similarity"})
                        </span>
                      </div>
                      <Link to="/matches" className="text-sky-300 hover:text-sky-200 font-semibold inline-flex items-center gap-1">
                        Inspect Breakdown <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Database Platform Statistics */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pb-14">
        <div className="rounded-3xl border border-blue-500/20 bg-[#060b16] p-6 sm:p-8 border-l-2 border-l-blue-500 border-r-2 border-r-cyan-400">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
            <div>
              <span className="pill-aurora mb-2">LIVE DATABASE METRICS</span>
              <h2 className="font-display text-xl font-bold italic text-white">Live Platform Statistics</h2>
              <p className="text-xs text-slate-400">Queried directly from the active ALP database (demo + live records)</p>
            </div>
            <Link to="/dashboard" className="text-xs font-semibold text-sky-300 hover:underline inline-flex items-center gap-1">
              Open Full Analytics <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
            {[
              { label: "Lost Reports", val: metrics?.total_lost ?? "—" },
              { label: "Found Reports", val: metrics?.total_found ?? "—" },
              { label: "Potential Matches", val: metrics?.potential_matches ?? "—" },
              { label: "Pending Verification", val: metrics?.pending_verification ?? "—" },
              { label: "Recovered Items", val: metrics?.recovered_items ?? "—" },
            ].map((st) => (
              <div key={st.label} className="rounded-2xl border border-blue-500/15 bg-[#030712] p-4">
                <div className="font-display text-2xl sm:text-3xl font-bold bg-gradient-to-r from-white to-sky-300 bg-clip-text text-transparent tabular-nums">
                  {st.val}
                </div>
                <div className="text-xs text-slate-400 mt-1">{st.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pb-14 space-y-6">
        <div className="text-center max-w-2xl mx-auto">
          <span className="pill-aurora mb-2">STEP BY STEP</span>
          <h2 className="font-display text-2xl sm:text-3xl font-bold italic text-white">How ALP Works</h2>
          <p className="text-sm text-slate-400 mt-2">
            From multimodal intake to conflict-aware scoring and blind human-reviewed recovery.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {HOW_IT_WORKS.map((item) => (
            <div key={item.step} className="rounded-2xl border border-blue-500/20 bg-[#060b16] p-6 space-y-3 glass-card-hover">
              <div className="icon-orb h-10 w-10 font-display text-sm font-bold">{item.step}</div>
              <h3 className="font-display text-lg font-bold text-white">{item.title}</h3>
              <p className="text-xs text-slate-400 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* AI Technology Explanation */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pb-16">
        <div className="rounded-3xl border border-blue-500/20 bg-[#060b16] p-6 sm:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <span className="pill-aurora mb-2">SCORING &amp; EVALUATION</span>
              <h2 className="font-display text-2xl font-bold italic text-white">Transparent AI Architecture</h2>
              <p className="text-sm text-slate-400 mt-1">
                Every score is explainable, calibrated, and continuously evaluated in our AI Testing Lab.
              </p>
            </div>
            <Link to="/ai-lab" className="btn-secondary text-xs w-fit">
              <FlaskConical className="h-4 w-4 text-sky-300" /> Open AI Testing Lab
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { icon: Eye, title: "Image Understanding", desc: "Identifies object category, hex color swatches, silhouette shape, and visual cues via Gemini Vision or deterministic CV." },
              { icon: Cpu, title: "5-Signal Scoring", desc: "Blends Visual (30%), Semantic (25%), Distinguishing Features (15%), Geo (15%), and Time (15%) with explicit conflict penalties." },
              { icon: Lock, title: "Sealed Verification", desc: "Detective AI generates blind questions from confidential clues and never auto-approves ownership on AI confidence alone." },
              { icon: CheckCircle2, title: "Labelled Eval Lab", desc: "Measure genuine Precision, Recall, F1 Score, and false-positive risks against our curated benchmark dataset." },
            ].map((tech) => {
              const Icon = tech.icon;
              return (
                <div key={tech.title} className="rounded-2xl border border-blue-500/15 bg-[#030712] p-5 space-y-3">
                  <div className="icon-orb h-10 w-10">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-display text-sm font-bold text-white">{tech.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{tech.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-blue-500/15 bg-[#010308]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-2.5">
            <AlpLogo size="sm" />
            <span className="font-display font-bold italic text-white">ALP</span>
            <span>— Lost Something? Let AI Find It.</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/discovery" className="hover:text-sky-300 transition">Discovery Center</Link>
            <Link to="/matches" className="hover:text-sky-300 transition">Matches</Link>
            <Link to="/detective" className="hover:text-sky-300 transition">Detective AI</Link>
            <Link to="/ai-lab" className="hover:text-sky-300 transition">AI Testing Lab</Link>
            <Link to="/auth" className="hover:text-sky-300 transition">Sign In</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
