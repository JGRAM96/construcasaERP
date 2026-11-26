/**
 * Aviso legal/producto en rutas `/demo/*` (montado desde AppShell).
 */
export function DemoSelfServiceDisclaimer() {
  return (
    <p
      className="mb-4 rounded-lg border border-slate-200/90 bg-slate-50/80 px-3 py-2.5 text-center text-[13px] leading-snug text-tuvia-dark/70 sm:text-left"
      role="note"
    >
      Vista demo con datos simulados. Las funciones disponibles dependen del plan que elijas.
    </p>
  );
}
