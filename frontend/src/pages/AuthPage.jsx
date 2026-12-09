import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, ArrowLeft, Lock, Mail, ShieldCheck, User, Zap } from "lucide-react";
import { AlpLogo } from "../components/Layout";
import { useAuth } from "../context/AuthContext";

export default function AuthPage() {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    phone: "",
    campus_zone: "Central Library",
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { login, register } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (mode === "login") {
        const user = await login(form.email, form.password);
        navigate(user.role === "admin" ? "/admin" : "/dashboard");
      } else {
        await register(form);
        navigate("/dashboard");
      }
    } catch (err) {
      setError(err.message || "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const quickDemo = async (email, password, target) => {
    setError("");
    setSubmitting(true);
    try {
      await login(email, password);
      navigate(target);
    } catch (err) {
      setError(err.message || "Demo login failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-grid-pattern relative">
      <div className="w-full max-w-md space-y-5 relative z-10">
        <Link to="/" className="inline-flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-sky-300 transition">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to ALP Home
        </Link>

        <div className="gradient-frame">
          <div className="gradient-frame-inner p-7 space-y-6">
          <div className="flex items-center gap-3.5">
            <AlpLogo />
            <div>
              <h1 className="font-display text-lg font-bold italic text-white tracking-wide">
                AL<span className="text-sky-400">P</span>
              </h1>
              <p className="text-xs text-slate-400">
                {mode === "login" ? "Sign in to your recovery workspace" : "Create your ALP account"}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 rounded-xl bg-[#02040a] p-1 border border-blue-500/20">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError("");
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                mode === "login"
                  ? "bg-gradient-to-r from-blue-600 to-cyan-500 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError("");
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                mode === "register"
                  ? "bg-gradient-to-r from-blue-600 to-cyan-500 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Register
            </button>
          </div>

          {error && (
            <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" && (
              <div>
                <label htmlFor="auth-fullname" className="block text-xs font-medium text-slate-400 mb-1.5">Full Name</label>
                <div className="relative">
                  <User className="h-4 w-4 text-slate-400 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    placeholder="Jordan Taylor"
                    className="input-dark pl-11"
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-slate-400 mb-1.5">Email Address</label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-400 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="you@example.com"
                  className="input-dark pl-11"
                />
              </div>
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-slate-400 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-400 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="••••••••"
                  className="input-dark pl-11"
                />
              </div>
            </div>

            {mode === "register" && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="auth-phone" className="block text-xs font-medium text-slate-400 mb-1.5">Phone (Optional)</label>
                  <input
                    id="auth-phone"
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+1-555-0199"
                    className="input-dark"
                  />
                </div>
                <div>
                  <label htmlFor="auth-zone" className="block text-xs font-medium text-slate-400 mb-1.5">Primary Zone</label>
                  <input
                    id="auth-zone"
                    type="text"
                    value={form.campus_zone}
                    onChange={(e) => setForm({ ...form, campus_zone: e.target.value })}
                    className="input-dark"
                  />
                </div>
              </div>
            )}

            <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
              {submitting ? "Authenticating..." : mode === "login" ? "Sign In" : "Create Account"}
            </button>
          </form>

          <div className="pt-4 border-t border-blue-500/15 space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-center">
              Quick Demo Access
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => quickDemo("alex.mercer@campus.edu", "Detective2026!", "/dashboard")}
                className="rounded-xl border border-blue-500/35 bg-[#070f21] px-3 py-2.5 text-left hover:border-sky-400 transition"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-sky-300">
                  <Zap className="h-3.5 w-3.5" /> Demo User
                </div>
                <div className="text-[10px] text-slate-400 truncate mt-0.5">Alex Mercer · Owner</div>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => quickDemo("admin@detective.ai", "AdminDetective2026!", "/admin")}
                className="rounded-xl border border-cyan-500/35 bg-[#070f21] px-3 py-2.5 text-left hover:border-cyan-300 transition"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-300">
                  <ShieldCheck className="h-3.5 w-3.5" /> Demo Admin
                </div>
                <div className="text-[10px] text-slate-400 truncate mt-0.5">Chief Vance · Reviewer</div>
              </button>
            </div>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}
