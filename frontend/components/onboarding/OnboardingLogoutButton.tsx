"use client";

import { logout } from "@/lib/session";

/** Cierre de sesión en el flujo de onboarding (sin Sidebar). */
export function OnboardingLogoutButton() {
  return (
    <button type="button" onClick={logout} className="text-xs text-tuvia-dark/50 hover:underline">
      Cerrar sesión
    </button>
  );
}
