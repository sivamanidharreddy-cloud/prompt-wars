import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Lock, Save, UserCircle2 } from "lucide-react";
import { apiRequest } from "../api";
import { useAuth } from "../context/AuthContext";

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({ full_name: "", phone: "", campus_zone: "", bio: "" });
  const [myReports, setMyReports] = useState([]);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!user) return;
    setForm({
      full_name: user.full_name || "",
      phone: user.phone || "",
      campus_zone: user.campus_zone || "",
      bio: user.bio || "",
    });
    apiRequest("/reports?mine_only=true")
      .then((res) => setMyReports(res))
      .catch(() => {});
  }, [user]);

  const handleSave = async (e) => {
    e.preventDefault();
    const updated = await apiRequest("/auth/me", {
      method: "PUT",
      body: JSON.stringify(form),
    });
    setUser(updated);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  if (!user) {
    return (
      <div className="glass-card rounded-2xl p-8 text-center space-y-4">
        <p className="text-slate-300">Sign in to manage your investigator profile and submitted reports.</p>
        <Link to="/auth" className="btn-primary">Sign In</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white flex items-center gap-2.5">
          <UserCircle2 className="h-7 w-7 text-cyan-400" /> Investigator Profile
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Account: {user.email} · Role: <span className="uppercase text-cyan-300 font-semibold">{user.role}</span>
          {user.is_demo ? " · DEMO ACCOUNT" : ""}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSave} className="glass-card rounded-2xl p-6 space-y-4 h-fit">
          <h2 className="font-display text-base font-bold text-white">Profile Details</h2>
          <div>
            <label htmlFor="prof-name" className="block text-xs font-medium text-slate-400 mb-1">Full Name</label>
            <input
              id="prof-name"
              type="text"
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="input-dark"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-phone" className="block text-xs font-medium text-slate-400 mb-1">Phone</label>
              <input
                id="prof-phone"
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="input-dark"
              />
            </div>
            <div>
              <label htmlFor="prof-zone" className="block text-xs font-medium text-slate-400 mb-1">Primary Zone</label>
              <input
                id="prof-zone"
                type="text"
                value={form.campus_zone}
                onChange={(e) => setForm({ ...form, campus_zone: e.target.value })}
                className="input-dark"
              />
            </div>
          </div>
          <div>
            <label htmlFor="prof-bio" className="block text-xs font-medium text-slate-400 mb-1">Bio / Recovery Notes</label>
            <textarea
              id="prof-bio"
              rows={3}
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
              className="input-dark"
            />
          </div>
          <div className="flex items-center gap-3">
            <button type="submit" className="btn-primary text-xs">
              <Save className="h-4 w-4" /> Save Profile
            </button>
            {saved && (
              <span className="text-xs text-emerald-300 flex items-center gap-1">
                <CheckCircle2 className="h-4 w-4" /> Saved!
              </span>
            )}
          </div>
        </form>

        <div className="glass-card rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-white">Your Submitted Reports ({myReports.length})</h2>
          <div className="space-y-3">
            {myReports.length === 0 ? (
              <p className="text-xs text-slate-400">You have not filed any reports yet.</p>
            ) : (
              myReports.map((r) => (
                <div key={r.id} className="rounded-xl bg-slate-950/75 border border-slate-800 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-white">{r.item_name}</span>
                    <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold uppercase text-cyan-300">
                      {r.report_type} · {r.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400">{r.location_name} · {r.event_date}</div>
                  {r.private_verification_clue && (
                    <div className="flex items-start gap-1.5 text-[11px] text-purple-300 pt-1">
                      <Lock className="h-3 w-3 shrink-0 mt-0.5" />
                      <span>Sealed clue (visible only to you): {r.private_verification_clue}</span>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
