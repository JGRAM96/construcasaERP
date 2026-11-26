/**
 * Detección de entorno móvil sin depender de hooks de media query
 * (más fiable en WebView / Android / Safari iOS).
 */
export function isMobileDevice(): boolean {
  if (typeof window === "undefined") return false;

  const widthCheck = window.innerWidth <= 768;
  const uaCheck = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  return widthCheck || uaCheck;
}
