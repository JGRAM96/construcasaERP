"use client";

import { useState, useEffect } from "react";

/**
 * Padding inferior cuando el teclado virtual reduce visualViewport
 * (evita que la barra fija tape campos).
 */
export function useVisualViewportBottomPadding(): number {
  const [pad, setPad] = useState(0);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;

    const update = () => {
      const kb = Math.max(
        0,
        window.innerHeight - (vv.offsetTop + vv.height)
      );
      setPad(Math.round(kb));
    };

    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  return pad;
}
