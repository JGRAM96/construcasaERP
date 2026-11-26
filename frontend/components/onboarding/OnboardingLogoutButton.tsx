"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabaseClient";
import { ORG_GATE_COOKIE_NAME } from "@/lib/orgGate";
import { clearPersistedQueryStorage } from "@/lib/rqPersistence";

/**
 * Cierre de sesión en flujo onboarding (sin Sidebar): signOut + limpiar gate + recarga a /login.
 */
export function OnboardingLogoutButton() {
  const [loading, setLoading] = useState(false);

  async function handleClick() {
    if (loading) return;
    setLoading(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {
      // Seguir con redirección dura aunque falle la red
    } finally {
      clearPersistedQueryStorage();
      document.cookie = `${ORG_GATE_COOKIE_NAME}=; Max-Age=0; path=/`;
      window.location.href = "/login";
    }
  }

  return (
    <button
      type="button"
      onClick={() => void handleClick()}
      disabled={loading}
      className="text-xs text-tuvia-dark/50 hover:underline disabled:opacity-60"
    >
      {loading ? "Cerrando sesión…" : "Cerrar sesión"}
    </button>
  );
}
