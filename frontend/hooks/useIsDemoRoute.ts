"use client";

import { usePathname } from "next/navigation";

/** Rutas bajo `/demo/*`: sin gates de suscripción ni límites de plan en UI. */
export function useIsDemoRoute(): boolean {
  const pathname = usePathname();
  return pathname.startsWith("/demo");
}
