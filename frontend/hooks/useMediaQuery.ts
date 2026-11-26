"use client";

import { useSyncExternalStore } from "react";

/**
 * Suscripción estable a `matchMedia` (correcto con SSR / hidratación).
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onStoreChange) => {
      if (typeof window === "undefined") return () => {};
      const mq = window.matchMedia(query);
      mq.addEventListener("change", onStoreChange);
      return () => mq.removeEventListener("change", onStoreChange);
    },
    () =>
      typeof window !== "undefined"
        ? window.matchMedia(query).matches
        : false,
    () => false
  );
}
