import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiRequest, getStoredToken, setStoredToken } from "../api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [health, setHealth] = useState({ ai_mode: "deterministic_fallback", live_ai_configured: false });
  const [unreadCount, setUnreadCount] = useState(0);

  const refreshHealth = useCallback(async () => {
    try {
      const h = await apiRequest("/health");
      setHealth(h);
    } catch {
      // ignore initial health failure
    }
  }, []);

  const refreshNotificationsCount = useCallback(async () => {
    if (!getStoredToken()) {
      setUnreadCount(0);
      return;
    }
    try {
      const list = await apiRequest("/notifications");
      setUnreadCount(list.filter((n) => !n.is_read).length);
    } catch {
      setUnreadCount(0);
    }
  }, []);

  const loadSession = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiRequest("/auth/me");
      setUser(me);
      await refreshNotificationsCount();
    } catch {
      setStoredToken("");
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [refreshNotificationsCount]);

  useEffect(() => {
    refreshHealth();
    loadSession();
  }, [refreshHealth, loadSession]);

  const login = async (email, password) => {
    const res = await apiRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setStoredToken(res.access_token);
    setUser(res.user);
    await refreshNotificationsCount();
    return res.user;
  };

  const register = async (payload) => {
    const res = await apiRequest("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    setStoredToken(res.access_token);
    setUser(res.user);
    await refreshNotificationsCount();
    return res.user;
  };

  const logout = () => {
    setStoredToken("");
    setUser(null);
    setUnreadCount(0);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loading,
        health,
        unreadCount,
        refreshNotificationsCount,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
