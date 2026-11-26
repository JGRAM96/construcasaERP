"use client";

import { useState, useEffect } from "react";

/** Móvil: ancho ≤ 768px (campo / obra). */
export const MOBILE_MAX_WIDTH_PX = 768;

export function useIsMobileBreakpoint(): boolean {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${MOBILE_MAX_WIDTH_PX}px)`);
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  return isMobile;
}
