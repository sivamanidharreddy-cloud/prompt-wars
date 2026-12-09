import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, CheckCheck, CheckCircle2, KeyRound, Sparkles } from "lucide-react";
import { apiRequest } from "../api";
import { useAuth } from "../context/AuthContext";

export default function NotificationsPage() {
  const { user, refreshNotificationsCount } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const list = await apiRequest("/notifications");
      setItems(list);
      await refreshNotificationsCount();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [user]);

  const markRead = async (id) => {
    await apiRequest(`/notifications/${id}/read`, { method: "POST" });
    await load();
  };

  const markAllRead = async () => {
    await apiRequest("/notifications/read-all", { method: "POST" });
    await load();
  };

  const iconFor = (cat) => {
    if (cat === "recovery") return <KeyRound className="h-4 w-4 text-emerald-400" />;
    if (cat === "verification") return <CheckCircle2 className="h-4 w-4 text-purple-400" />;
    return <Sparkles className="h-4 w-4 text-cyan-400" />;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white flex items-center gap-2.5">
            <Bell className="h-7 w-7 text-cyan-400" /> Notifications
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Stage 8 match alerts, verification reviews, and safe recovery updates
          </p>
        </div>
        {user && items.some((n) => !n.is_read) && (
          <button onClick={markAllRead} className="btn-secondary text-xs w-fit">
            <CheckCheck className="h-4 w-4 text-cyan-400" /> Mark All Read
          </button>
        )}
      </div>

      {!user ? (
        <div className="glass-card rounded-2xl p-8 text-center space-y-4">
          <p className="text-slate-300">Sign in to view your match and verification alerts.</p>
          <Link to="/auth" className="btn-primary">Sign In / Demo Mode</Link>
        </div>
      ) : loading ? (
        <div className="glass-card rounded-2xl p-8 text-center text-sm text-slate-400">Loading alerts...</div>
      ) : items.length === 0 ? (
        <div className="glass-card rounded-2xl p-8 text-center text-sm text-slate-400">
          No notifications yet.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <div
              key={n.id}
              className={`glass-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border ${
                n.is_read ? "border-slate-800/80 opacity-80" : "border-cyan-500/40 bg-cyan-500/5"
              }`}
            >
              <div className="flex items-start gap-3.5">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 border border-slate-700/70">
                  {iconFor(n.category)}
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-white">{n.title}</span>
                    {!n.is_read && <span className="h-2 w-2 rounded-full bg-cyan-400" />}
                  </div>
                  <p className="text-xs text-slate-300">{n.message}</p>
                  <div className="text-[11px] text-slate-500">
                    {new Date(n.created_at).toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {n.match_id && (
                  <Link to={`/verification?matchId=${n.match_id}`} className="btn-primary text-xs py-1.5 px-3">
                    Open Case
                  </Link>
                )}
                {!n.is_read && (
                  <button onClick={() => markRead(n.id)} className="btn-secondary text-xs py-1.5 px-3">
                    Mark Read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
