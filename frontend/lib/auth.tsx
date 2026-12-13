"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { ApiError, apiFetch, setStoredToken, getStoredToken } from "./api";
import { currentLocale } from "./i18n";

export interface AuthProfile {
  id: string;
  role: "parent" | "teacher" | "professional";
  display_name: string;
  locale: "fr" | "ar";
  school_name?: string | null;
  onboarding_completed?: boolean;
  email?: string | null;
}

export interface HealthInfo {
  status: string;
  storage?: string;
  ai?: { mode: "demo" | "live"; reachable: boolean; note?: string };
}

interface AuthCtx {
  user: AuthProfile | null;
  loading: boolean;
  health: HealthInfo | null;
  usesSupabase: boolean;
  login: (email: string, password: string) => Promise<AuthProfile>;
  register: (params: { email: string; password: string; role: "parent" | "teacher"; display_name: string }) => Promise<AuthProfile>;
  requestPasswordReset: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "";
const hasSupabase = Boolean(SUPABASE_URL && SUPABASE_KEY && !SUPABASE_URL.includes("YOUR-PROJECT"));

let sbClient: SupabaseClient | null = null;
function getSupabase() {
  if (!hasSupabase) return null;
  if (!sbClient) sbClient = createClient(SUPABASE_URL, SUPABASE_KEY);
  return sbClient;
}

const Ctx = createContext<AuthCtx>({
  user: null,
  loading: true,
  health: null,
  usesSupabase: hasSupabase,
  login: async () => { throw new Error("not ready"); },
  register: async () => { throw new Error("not ready"); },
  requestPasswordReset: async () => {},
  logout: async () => {},
  refreshUser: async () => {},
});

/** The language chosen on this device wins over the stored profile value, so switching
 * language before signing in is never lost; the profile is updated to match. */
async function syncLocale(me: AuthProfile): Promise<AuthProfile> {
  const loc = currentLocale();
  if (me.locale === loc) return me;
  try {
    await apiFetch("/api/me", { method: "PATCH", json: { locale: loc } });
  } catch {
    /* non-blocking */
  }
  return { ...me, locale: loc };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [health, setHealth] = useState<HealthInfo | null>(null);

  const refreshUser = useCallback(async () => {
    try {
      const h = await apiFetch<HealthInfo>("/api/health", { token: null });
      setHealth(h);
    } catch {
      /* backend offline handled in UI */
    }
    const sb = getSupabase();
    if (sb) {
      const { data } = await sb.auth.getSession();
      const tok = data.session?.access_token || null;
      setStoredToken(tok);
    }
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiFetch<AuthProfile>("/api/me");
      setUser(me);
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string): Promise<AuthProfile> => {
    const sb = getSupabase();
    if (sb) {
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error || !data.session) throw new ApiError(401, "invalid_credentials", error?.message || "invalid_credentials");
      setStoredToken(data.session.access_token);
    } else {
      const res = await apiFetch<{ access_token: string }>("/api/dev-auth/login", {
        method: "POST",
        json: { email, password },
        token: null,
      });
      setStoredToken(res.access_token);
    }
    const me = await syncLocale(await apiFetch<AuthProfile>("/api/me"));
    setUser(me);
    return me;
  };

  const register = async ({
    email,
    password,
    role,
    display_name,
  }: {
    email: string;
    password: string;
    role: "parent" | "teacher";
    display_name: string;
  }): Promise<AuthProfile> => {
    const sb = getSupabase();
    if (sb) {
      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: { data: { role, display_name, locale: currentLocale() } },
      });
      if (error) throw new ApiError(400, "validation_error", error.message);
      if (data.session) setStoredToken(data.session.access_token);
    } else {
      const res = await apiFetch<{ access_token: string }>("/api/dev-auth/register", {
        method: "POST",
        json: { email, password, role, display_name, locale: currentLocale() },
        token: null,
      });
      setStoredToken(res.access_token);
    }
    const me = await syncLocale(await apiFetch<AuthProfile>("/api/me"));
    setUser(me);
    return me;
  };

  const requestPasswordReset = async (email: string) => {
    const sb = getSupabase();
    if (sb) {
      const { error } = await sb.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/login`,
      });
      if (error) throw new ApiError(400, "generic", error.message);
    }
  };

  const logout = async () => {
    const sb = getSupabase();
    if (sb) await sb.auth.signOut();
    setStoredToken(null);
    setUser(null);
  };

  return (
    <Ctx.Provider
      value={{
        user,
        loading,
        health,
        usesSupabase: hasSupabase,
        login,
        register,
        requestPasswordReset,
        logout,
        refreshUser,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  return useContext(Ctx);
}

/** Home route of each role. */
export function homeFor(role: AuthProfile["role"]): string {
  return role === "teacher" ? "/teacher" : role === "professional" ? "/pro" : "/parent";
}
