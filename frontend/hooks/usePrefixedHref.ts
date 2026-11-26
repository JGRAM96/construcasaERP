"use client";

import { usePathname } from "next/navigation";
import { useCallback } from "react";

/** Devuelve la ruta de la app sin el prefijo `/demo` (para activos y títulos). */
export function useNormalizedAppPath(): string {
  const pathname = usePathname();
  return pathname.startsWith("/demo") ? pathname.slice(5) || "/" : pathname;
}

/**
 * Prefija rutas absolutas internas con `/demo` cuando la vista actual está en demo.
 */
export function usePrefixedHref() {
  const pathname = usePathname();
  const isDemo = pathname.startsWith("/demo");
  return useCallback(
    (path: string) => {
      if (!path.startsWith("/")) return path;
      if (!isDemo) return path;
      if (path.startsWith("/demo")) return path;
      return `/demo${path}`;
    },
    [isDemo]
  );
}
