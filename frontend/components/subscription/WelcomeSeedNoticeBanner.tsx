"use client";

/**
 * Aviso cuando la organización tiene datos de ejemplo generados al alta (obra/nómina/etc.).
 */
export function WelcomeSeedNoticeBanner() {
  return (
    <div
      className="shrink-0 border-b border-sky-200 bg-sky-50 px-4 py-2 text-center text-[13px] leading-snug text-sky-950 sm:text-left"
      role="status"
    >
      Estos son datos de ejemplo. Puedes editarlos o eliminarlos.
    </div>
  );
}
