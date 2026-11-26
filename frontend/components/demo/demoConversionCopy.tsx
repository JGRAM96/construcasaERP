"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { buildDemoRegisterHrefWithLead } from "@/lib/demoRegisterUrl";

const ctaBtnClass =
  "inline-flex items-center justify-center rounded-lg bg-tuvia-primary px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-tuvia-primary/90";

function DemoRegisterCtaLink({
  source,
  pathname,
  children,
  className,
}: {
  source: string;
  pathname: string;
  children: React.ReactNode;
  className?: string;
}) {
  const href = buildDemoRegisterHrefWithLead(source, pathname);
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

const box =
  "rounded-xl border border-slate-200/90 bg-white px-4 py-3.5 sm:px-5 sm:py-4 shadow-sm";
const lead = "text-base font-medium text-tuvia-dark leading-snug";
const body = "text-sm text-tuvia-dark/75 leading-relaxed";
const sub = "text-sm text-tuvia-dark/70 leading-relaxed";

/** Intro arriba del dashboard admin (demo). */
export function DashboardDemoIntro() {
  return (
    <section className={`${box} space-y-2`} aria-label="Mensaje demo">
      <p className={lead}>
        Esto es lo que normalmente no tienes claro en una obra… hasta que ya hay errores.
      </p>
    </section>
  );
}

/** Debajo de las métricas (StatCards), antes del resumen por obra. */
export function DashboardDemoAfterMetrics() {
  return (
    <section className={`${box} space-y-3`} aria-label="Beneficios demo">
      <p className={body}>Aquí puedes ver en segundos:</p>
      <ul className="list-disc space-y-1.5 pl-5 text-sm text-tuvia-dark/80">
        <li>cuánta gente trabajó realmente</li>
        <li>cuánto te está costando la semana</li>
        <li>y si todo está bajo control</li>
      </ul>
    </section>
  );
}

/** Pie del dashboard demo. */
export function DashboardDemoDisclaimer() {
  return (
    <p className="text-center text-xs text-tuvia-dark/45 pt-2">
      *Datos simulados para demostración*
    </p>
  );
}

/** CTA de registro bajo el dashboard admin (solo se monta en rutas demo desde la página). */
export function DashboardDemoRegisterCta() {
  const pathname = usePathname();
  return (
    <div className="flex justify-center pb-2 pt-4">
      <DemoRegisterCtaLink
        source="dashboard"
        pathname={pathname}
        className={ctaBtnClass}
      >
        Crear mi cuenta gratis
      </DemoRegisterCtaLink>
    </div>
  );
}

/**
 * Bloque breve de credibilidad (demo). Estilo discreto, sin tono promocional fuerte.
 */
export function DemoTrustConfidenceBlock() {
  return (
    <section
      className="flex items-start gap-2.5 rounded-lg border border-slate-200/70 bg-slate-50/45 px-3 py-2.5 sm:px-3.5 sm:py-3"
      aria-label="Contexto de uso"
    >
      <ShieldCheck
        className="w-3.5 h-3.5 shrink-0 text-slate-400 mt-0.5"
        strokeWidth={2}
        aria-hidden
      />
      <p className="text-xs sm:text-[13px] text-tuvia-dark/62 leading-snug">
        Este tipo de control ya lo están usando constructoras para evitar errores en pagos y
        costos.
      </p>
    </section>
  );
}

function WorkersDemoBlocks() {
  return (
    <div className="mb-6 space-y-4">
      <section className={`${box} space-y-2`}>
        <p className={lead}>Tener la lista es fácil. Tenerla bien controlada… no tanto.</p>
      </section>
      <section className={`${box} space-y-2`}>
        <p className={body}>
          Aquí están todos los trabajadores con su información base lista para usarse en
          asistencias y pagos.
        </p>
      </section>
    </div>
  );
}

function AttendanceDemoBlocks() {
  return (
    <div className="mb-6 space-y-4">
      <section className={`${box} space-y-2`}>
        <p className={lead}>Aquí es donde normalmente empieza el desorden en obra.</p>
      </section>
      <section className={`${box} space-y-2`}>
        <p className={body}>
          Faltas, días incompletos o registros mal llevados terminan afectando directamente la
          nómina.
        </p>
      </section>
      <section className={`${box} space-y-2`}>
        <p className={sub}>Con esto, cada día queda registrado de forma clara.</p>
      </section>
    </div>
  );
}

function PayrollDemoBlocks({ pathname }: { pathname: string }) {
  return (
    <div className="mb-6 space-y-4">
      <section className={`${box} space-y-2`}>
        <p className={lead}>De aquí salen los errores que más dinero cuestan.</p>
      </section>
      <section className={`${box} space-y-2`}>
        <p className={body}>
          La nómina se calcula automáticamente según asistencias reales. Sin cuentas manuales,
          sin suposiciones.
        </p>
      </section>
      <section className={`${box} space-y-2`}>
        <p className={sub}>Cada trabajador tiene su pago claro y justificado.</p>
      </section>
      <div className="flex justify-center pt-1">
        <DemoRegisterCtaLink source="payroll" pathname={pathname} className={ctaBtnClass}>
          Crear mi cuenta gratis
        </DemoRegisterCtaLink>
      </div>
    </div>
  );
}

function FinancialDemoBlocks({ pathname }: { pathname: string }) {
  return (
    <>
      <section className={`${box} space-y-2`}>
        <p className={lead}>Si no sabes esto, no sabes realmente cómo va tu obra.</p>
      </section>
      <section className={`${box} space-y-2`}>
        <p className={body}>
          Aquí ves el costo real acumulado, combinando mano de obra y materiales.
        </p>
      </section>
      <section className={`${box} space-y-2`}>
        <p className={sub}>Sin estimaciones… números reales.</p>
      </section>
      <div className="flex justify-center pt-1">
        <DemoRegisterCtaLink source="financial" pathname={pathname} className={ctaBtnClass}>
          Crear mi cuenta gratis
        </DemoRegisterCtaLink>
      </div>
    </>
  );
}

/** Copy de la pantalla Recibo (demo). Reutilizable en `/demo/recibo`. */
export function ReceiptDemoBlocks() {
  return (
    <div className="mb-6 space-y-4">
      <section className={`${box} space-y-2`}>
        <p className={lead}>Esto es lo que termina respaldando todo.</p>
      </section>
      <section className={`${box} space-y-2`}>
        <p className={body}>
          Recibos claros, listos para entregar, sin depender de Excel o formatos manuales.
        </p>
      </section>
      <section className={`${box} space-y-2`}>
        <p className={sub}>Cada pago queda documentado.</p>
      </section>
    </div>
  );
}

/** CTA final en la demo (p. ej. al pie de `/demo/recibo`). */
export function DemoFinalCtaBlock() {
  const pathname = usePathname();
  return (
    <section
      className={`${box} mt-2 space-y-4 text-center max-w-xl mx-auto`}
      aria-label="Siguiente paso"
    >
      <p className={lead}>Si esto te hace sentido, lo puedes tener funcionando en tu obra.</p>
      <p className={`${body} max-w-md mx-auto`}>
        Se configura con tus trabajadores y tu forma de trabajar. No necesitas cambiar todo tu
        proceso.
      </p>
      <div className="pt-1">
        <DemoRegisterCtaLink source="recibo" pathname={pathname} className={ctaBtnClass}>
          Probar en mi obra
        </DemoRegisterCtaLink>
      </div>
    </section>
  );
}

/**
 * Copy estratégico solo en rutas demo (excepto dashboard admin, que usa slots en la vista).
 */
export function DemoRouteConversionCopy() {
  const pathname = usePathname();
  if (!pathname.startsWith("/demo")) return null;

  if (pathname === "/demo/workers") {
    return <WorkersDemoBlocks />;
  }

  if (/^\/demo\/projects\/[^/]+\/attendance$/.test(pathname)) {
    return <AttendanceDemoBlocks />;
  }

  if (pathname === "/demo/payroll" || pathname.startsWith("/demo/payroll/")) {
    return <PayrollDemoBlocks pathname={pathname} />;
  }

  if (pathname === "/demo/financial") {
    return (
      <div className="mb-6 space-y-4">
        <FinancialDemoBlocks pathname={pathname} />
        <DemoTrustConfidenceBlock />
      </div>
    );
  }

  return null;
}
