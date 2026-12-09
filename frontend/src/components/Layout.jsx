import React, { useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  Bot,
  CheckCircle2,
  Compass,
  Cpu,
  FilePlus2,
  FlaskConical,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Radar,
  SearchCheck,
  ShieldAlert,
  Sparkles,
  UserCircle2,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const NAV_ITEMS = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/discovery", label: "AI Discovery", icon: Compass },
  { to: "/report-lost", label: "Report Lost", icon: SearchCheck },
  { to: "/report-found", label: "Report Found", icon: FilePlus2 },
  { to: "/matches", label: "AI Matches", icon: Sparkles },
  { to: "/detective", label: "Detective AI", icon: Bot },
  { to: "/verification", label: "Verification", icon: CheckCircle2 },
  { to: "/recovery", label: "Recovery", icon: Radar },
  { to: "/notifications", label: "Notifications", icon: Bell, badge: true },
  { to: "/ai-lab", label: "AI Testing Lab", icon: FlaskConical },
  { to: "/profile", label: "Profile", icon: UserCircle2 },
];

export function AlpLogo({ size = "md" }) {
  const dim = size === "sm" ? "h-8 w-8" : "h-10 w-10";
  return (
    <div
      className={`flex ${dim} items-center justify-center rounded-full bg-gradient-to-br from-blue-600 via-blue-500 to-cyan-400 shadow-lg shadow-blue-950/60 shrink-0`}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5 text-white" fill="none" stroke="currentColor" strokeWidth="2.2">
        <path d="M12 3l8 16H4L12 3z" strokeLinejoin="round" />
        <path d="M8.5 14h7" strokeLinecap="round" />
      </svg>
    </div>
  );
}

export default function Layout({ children }) {
  const { user, logout, health, unreadCount } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const items = user?.role === "admin"
    ? [...NAV_ITEMS, { to: "/admin", label: "Admin Console", icon: ShieldAlert }]
    : NAV_ITEMS;

  const currentNav = items.find((i) => location.pathname.startsWith(i.to));
  const initials = (user?.full_name || "A")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row text-slate-100 bg-grid-pattern">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-blue-500/15 bg-[#03060f]/95 backdrop-blur-2xl z-30">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-blue-500/15">
          <AlpLogo />
          <div>
            <Link to="/" className="font-display text-base font-bold tracking-wider text-white block leading-none">
              <span className="text-white">AL</span>
              <span className="text-sky-400">P</span>
            </Link>
            <span className="text-[10px] font-semibold tracking-widest text-sky-300/90 uppercase">
              AI Lost &amp; Found
            </span>
          </div>
        </div>

        <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `group relative flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? "bg-gradient-to-r from-blue-600/25 via-blue-500/15 to-cyan-500/15 text-white border border-blue-400/45"
                      : "text-slate-400 hover:bg-blue-950/40 hover:text-slate-100"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-gradient-to-b from-blue-500 to-cyan-400" />
                    )}
                    <span className="flex items-center gap-3">
                      <Icon className={`h-4 w-4 ${isActive ? "text-sky-300" : "group-hover:text-sky-300 transition"}`} />
                      {item.label}
                    </span>
                    {item.badge && unreadCount > 0 && (
                      <span className="rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 px-2 py-0.5 text-[10px] font-bold text-[#02040a]">
                        {unreadCount}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-blue-500/15 space-y-3">
          <div className="rounded-xl bg-[#070d1b] border border-blue-500/20 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <Cpu className="h-3.5 w-3.5 text-sky-400" />
              {health.live_ai_configured ? "Live Vision AI Active" : "Deterministic CV Engine"}
            </div>
            <p className="mt-1 text-[11px] text-slate-400 leading-snug">
              {health.live_ai_configured
                ? `Mode: ${health.ai_mode}`
                : "Transparent offline CV + TF-IDF fallback."}
            </p>
          </div>

          {user ? (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#070d1b] px-3 py-2.5 border border-blue-500/20">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-cyan-400 text-xs font-bold text-white">
                  {initials}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-white">{user.full_name}</div>
                  <div className="truncate text-[10px] text-slate-400">
                    {user.role.toUpperCase()} {user.is_demo ? "• DEMO" : ""}
                  </div>
                </div>
              </div>
              <button
                onClick={handleLogout}
                title="Sign out"
                aria-label="Sign out"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-950/60 hover:text-rose-400 transition"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <Link to="/auth" className="btn-primary w-full text-xs py-2">
              <LogIn className="h-4 w-4" /> Sign In / Demo
            </Link>
          )}
        </div>
      </aside>

      {/* Mobile Topbar */}
      <header className="lg:hidden sticky top-0 z-40 flex items-center justify-between border-b border-blue-500/15 bg-[#03060f]/95 backdrop-blur-xl px-4 py-3">
        <Link to="/" className="flex items-center gap-2.5">
          <AlpLogo size="sm" />
          <span className="font-display text-sm font-bold tracking-wider">ALP</span>
        </Link>
        <div className="flex items-center gap-2">
          {user && (
            <Link to="/notifications" aria-label="Notifications" className="relative p-2 text-slate-300">
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-sky-400" />}
            </Link>
          )}
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle Menu"
            className="rounded-lg border border-blue-500/30 p-2 text-slate-200"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 top-[57px] z-30 bg-[#02040a]/95 backdrop-blur-xl p-4 overflow-y-auto space-y-2">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-xl px-4 py-3 text-sm font-medium ${
                    isActive
                      ? "bg-blue-600/20 text-white border border-blue-400/45"
                      : "text-slate-300 bg-[#070d1b]"
                  }`
                }
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.badge && unreadCount > 0 && (
                  <span className="rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 px-2 py-0.5 text-xs font-bold text-[#02040a]">
                    {unreadCount}
                  </span>
                )}
              </NavLink>
            );
          })}
          <div className="pt-4 border-t border-blue-500/15">
            {user ? (
              <button onClick={handleLogout} className="btn-secondary w-full text-rose-300">
                <LogOut className="h-4 w-4" /> Sign Out ({user.email})
              </button>
            ) : (
              <Link to="/auth" onClick={() => setMobileOpen(false)} className="btn-primary w-full">
                <LogIn className="h-4 w-4" /> Sign In / Register
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Main Content + Desktop Command Bar */}
      <div className="flex-1 lg:pl-64 min-w-0 flex flex-col">
        <div className="hidden lg:flex items-center justify-between border-b border-blue-500/15 bg-[#03060f]/80 backdrop-blur-xl px-8 h-14 sticky top-0 z-20">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500">ALP</span>
            <span className="text-slate-600">/</span>
            <span className="font-semibold text-slate-200">{currentNav?.label || "Workspace"}</span>
            {user?.is_demo && <span className="ml-2 pill-aurora">DEMO SESSION</span>}
          </div>
          <div className="flex items-center gap-2.5">
            <Link to="/discovery" className="btn-secondary text-xs py-1.5 px-3 border-blue-400/35 text-sky-300">
              <Compass className="h-3.5 w-3.5" /> AI Discovery
            </Link>
            <Link to="/report-lost" className="btn-secondary text-xs py-1.5 px-3">
              + Report Lost
            </Link>
            <Link to="/report-found" className="btn-secondary text-xs py-1.5 px-3">
              + Report Found
            </Link>
            <Link to="/detective" className="btn-primary text-xs py-1.5 px-3.5">
              <Bot className="h-3.5 w-3.5" /> Detective AI
            </Link>
          </div>
        </div>

        <main className="flex-1">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 lg:py-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
