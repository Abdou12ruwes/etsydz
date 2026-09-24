"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { getSupabaseClient } from "@/lib/supabaseClient";

const AuthContext = createContext({
  user: null,
  session: null,
  loading: true,
  signOut: async () => {},
});

// Every authenticated user gets exactly one profile row with the hardcoded
// role "buyer". The role NEVER comes from client input, and existing rows
// are never updated here, so no escalation path exists.
async function ensureBuyerProfile(supabase, user) {
  if (!supabase || !user) return;
  try {
    const { data } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", user.id)
      .maybeSingle();
    if (data) return;
    await supabase.from("profiles").insert({
      id: user.id,
      full_name: user.user_metadata?.full_name || null,
      role: "buyer",
    });
  } catch {
    // Non-blocking: RLS + the unique PK keep this safe to retry on next event.
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  // If no client is configured there will never be a session: not loading.
  const [loading, setLoading] = useState(() => Boolean(getSupabaseClient()));

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return undefined;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null);
      setLoading(false);
      if (data.session?.user) ensureBuyerProfile(supabase, data.session.user);
    });
    const { data: sub } = supabase.auth.onAuthStateChange(
      (_event, newSession) => {
        setSession(newSession ?? null);
        if (newSession?.user) ensureBuyerProfile(supabase, newSession.user);
      }
    );
    return () => sub.subscription.unsubscribe();
  }, []);

  const signOut = async () => {
    const supabase = getSupabaseClient();
    if (supabase) await supabase.auth.signOut();
    setSession(null);
  };

  return (
    <AuthContext.Provider
      value={{ user: session?.user ?? null, session, loading, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
