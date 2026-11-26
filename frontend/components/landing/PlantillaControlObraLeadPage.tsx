"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ChevronDown,
  FileSpreadsheet,
  Loader2,
  Wallet,
} from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { postDemoRequest } from "@/lib/demoRequestApi";
import { LandingFooter } from "./LandingFooter";
import { cn } from "@/lib/utils";

/** Cuerpo enviado en `message`; leadType/source van aparte y el backend los anexa. */
const LEAD_MESSAGE = `Lead magnet: plantilla Excel control de obra
Fuente: landing /plantilla-control-obra`;

const LEAD_TYPE = "lead_magnet_excel";
const LEAD_SOURCE_KEY = "landing_control_obra";

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

const FAQ_ITEMS = [
  {
    q: "¿Es realmente gratis?",
    a: "Sí. La plantilla no tiene costo. Solo pedimos tus datos para enviártela por correo y darte acceso al archivo.",
  },
  {
    q: "¿Necesito instalar algo?",
    a: "Solo Microsoft Excel o una hoja de cálculo compatible (por ejemplo LibreOffice). No instalas programas extra.",
  },
  {
    q: "¿Funciona para cualquier tipo de obra?",
    a: "Está pensada para obras de construcción típicas en México (materiales, mano de obra semanal y seguimiento de utilidad). Puedes adaptarla a tu tipo de proyecto.",
  },
];

function scrollToForm() {
  document.getElementById("descargar")?.scrollIntoView({ behavior: "smooth" });
}

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
  }
}

/** Solo tras envío exitoso; exige window.fbq. */
function trackMetaLeadSuccess(): void {
  if (typeof window === "undefined" || typeof window.fbq !== "function") return;
  window.fbq("track", "Lead");
  window.fbq("track", "CompleteRegistration");
}

export function PlantillaControlObraLeadPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    email?: string;
    phone?: string;
  }>({});
  const [success, setSuccess] = useState(false);
  const [redirectSeconds, setRedirectSeconds] = useState(12);

  useEffect(() => {
    if (!success) return;
    setRedirectSeconds(12);
    const interval = window.setInterval(() => {
      setRedirectSeconds((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    const timeout = window.setTimeout(() => {
      router.push("/");
    }, 12_000);
    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [success, router]);

  function validateFields(): boolean {
    const n = name.trim();
    const em = email.trim();
    const ph = phone.trim();
    const next: typeof fieldErrors = {};
    if (!n) next.name = "Escribe tu nombre.";
    if (!em) next.email = "Escribe tu correo electrónico.";
    else if (!isValidEmail(em)) next.email = "Introduce un correo electrónico válido.";
    if (!ph) next.phone = "Escribe tu número de WhatsApp.";
    setFieldErrors(next);
    if (Object.keys(next).length > 0) {
      setError("Revisa los campos marcados.");
      return false;
    }
    setError(null);
    return true;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validateFields()) return;
    const n = name.trim();
    const em = email.trim();
    const ph = phone.trim();
    setLoading(true);
    try {
      await postDemoRequest({
        name: n,
        email: em,
        phone: ph,
        message: LEAD_MESSAGE,
        leadType: LEAD_TYPE,
        source: LEAD_SOURCE_KEY,
      });
      trackMetaLeadSuccess();
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar. Intenta de nuevo.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-50 border-b border-slate-200/60 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:h-[4.25rem] sm:px-6">
          <Logo variant="navbar" href="/" className="h-8 w-[120px]" />
          <Link
            href="/login"
            className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
          >
            Iniciar sesión
          </Link>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden px-4 pb-16 pt-12 sm:px-6 sm:pb-20 sm:pt-16">
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,#f8fafc_0%,#ffffff_50%,#f1f5f9_100%)]" />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_100%_50%_at_50%_-10%,rgba(30,58,138,0.1),transparent_55%)]" />

          <div className="relative mx-auto max-w-3xl text-center">
            <p className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/90 px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600 shadow-sm">
              <FileSpreadsheet className="h-3.5 w-3.5 text-tuvia-primary" />
              Plantilla desarrollada por Tuvia
            </p>
            <h1 className="mt-6 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl sm:leading-tight lg:text-5xl">
              ¿No sabes si tu obra te está dejando dinero?
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-slate-600 sm:text-xl">
              Descarga gratis una plantilla para controlar materiales, nómina y
              utilidad en tu obra.
            </p>
            <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={scrollToForm}
                className="inline-flex min-h-[52px] items-center justify-center rounded-full bg-tuvia-primary px-8 py-3.5 text-base font-semibold text-white shadow-lg shadow-tuvia-primary/25 transition hover:bg-tuvia-primary/90"
              >
                Descargar plantilla gratis
              </button>
            </div>
            <p className="mt-3 text-sm text-slate-500">Gratis — sin compromiso</p>
          </div>
        </section>

        {/* Dolor */}
        <section className="border-y border-slate-100 bg-slate-50/80 px-4 py-14 sm:px-6 sm:py-20">
          <div className="mx-auto max-w-3xl">
            <h2 className="text-center text-2xl font-bold text-slate-900 sm:text-3xl">
              Lo que pasa en muchas obras
            </h2>
            <ul className="mt-10 space-y-6">
              {[
                {
                  title: "Materiales en Excel suelto",
                  body: "Listas que no conversan con la nómina ni con lo que realmente gastaste al cierre del mes.",
                },
                {
                  title: "Nómina en papel o capturas",
                  body: "Cuesta ver la foto completa: semana a semana, contra presupuesto y contra lo que cobras.",
                },
                {
                  title: "Dinero sin control real",
                  body: "Sabes lo que facturaste, pero no con claridad si la obra dejó utilidad o se la comieron los sobrecostos.",
                },
              ].map((item) => (
                <li
                  key={item.title}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
                >
                  <div className="flex items-start gap-3">
                    <Wallet className="mt-0.5 h-5 w-5 shrink-0 text-tuvia-primary" />
                    <div>
                      <h3 className="font-semibold text-slate-900">{item.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-base">
                        {item.body}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Qué incluye */}
        <section className="px-4 py-14 sm:px-6 sm:py-20">
          <div className="mx-auto max-w-3xl">
            <h2 className="text-center text-2xl font-bold text-slate-900 sm:text-3xl">
              Qué incluye la plantilla
            </h2>
            <ul className="mt-10 grid gap-4 sm:grid-cols-1 sm:gap-5">
              {[
                "Control de materiales (entradas y seguimiento por partida)",
                "Control de nómina semanal (para ver costo de mano de obra claro)",
                "Cálculo automático de utilidad con lo que cargues en la hoja",
              ].map((text) => (
                <li
                  key={text}
                  className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-4 sm:px-5"
                >
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  <span className="text-base leading-relaxed text-slate-700">{text}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Credibilidad */}
        <section className="bg-slate-900 px-4 py-14 text-white sm:px-6 sm:py-20">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-lg leading-relaxed text-slate-200 sm:text-xl">
              Soy Gustavo, arquitecto y constructor. He trabajado en obra y sé lo
              difícil que es tener control real de costos.
            </p>
            <p className="mt-6 text-lg leading-relaxed text-slate-300 sm:text-xl">
              Por eso desarrollamos esta plantilla en Tuvia.
            </p>
          </div>
        </section>

        {/* Formulario */}
        <section
          id="descargar"
          className="scroll-mt-24 px-4 py-14 sm:px-6 sm:py-20"
        >
          <div className="mx-auto max-w-lg">
            <div className="text-center">
              <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">
                Descarga la plantilla
              </h2>
              <p className="mt-3 text-slate-600">
                Déjanos tus datos y te enviamos el archivo Excel por correo.
              </p>
            </div>

            <div className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 shadow-lg shadow-slate-200/50 sm:p-8">
              {success ? (
                <div className="text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100">
                    <CheckCircle2 className="h-8 w-8 text-emerald-600" />
                  </div>
                  <div className="mt-6 space-y-4 text-left text-slate-700">
                    <p className="whitespace-pre-line text-base font-semibold leading-relaxed text-slate-900">
                      {`Listo. Te enviamos la plantilla a tu correo.

Revisa tu bandeja de entrada o spam.

Si no lo encuentras en 2 minutos:
busca 'Tuvia' o revisa promociones/spam.

👉 Marca el correo como importante para recibir más herramientas como esta.`}
                    </p>
                  </div>

                  <div className="mt-6 rounded-xl border border-slate-200/80 bg-slate-100/90 p-4 text-left text-xs leading-relaxed text-slate-600 sm:text-sm">
                    <p className="font-medium text-slate-700">
                      Esta plantilla funciona mejor si la usas en una obra activa.
                    </p>
                    <p className="mt-3">
                      En los próximos días te voy a compartir:
                      <br />• Cómo detectar pérdidas en obra
                      <br />• Cómo reducir errores en nómina
                      <br />• Cómo automatizar este control
                    </p>
                    <p className="mt-3 text-slate-500">(Revisa tu correo)</p>
                  </div>

                  <p className="mt-6 text-sm text-slate-600">
                    {redirectSeconds > 0
                      ? `Serás redirigido en ${redirectSeconds} segundo${redirectSeconds === 1 ? "" : "s"}…`
                      : "Redirigiendo…"}
                  </p>

                  <Link
                    href="/"
                    className="mt-6 inline-flex min-h-[52px] w-full items-center justify-center rounded-full border border-slate-200 bg-white px-6 py-3.5 text-base font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50"
                  >
                    Ir al sitio
                  </Link>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div>
                    <label
                      htmlFor="lead-name"
                      className="mb-1.5 block text-sm font-medium text-slate-700"
                    >
                      Nombre
                    </label>
                    <input
                      id="lead-name"
                      name="name"
                      type="text"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        setFieldErrors((f) => ({ ...f, name: undefined }));
                      }}
                      className={cn(
                        "h-12 w-full rounded-xl border px-4 text-base text-slate-900 outline-none ring-tuvia-primary/30 transition placeholder:text-slate-400 focus:ring-2",
                        fieldErrors.name
                          ? "border-red-300 focus:border-red-400 focus:ring-red-200"
                          : "border-slate-200 focus:border-tuvia-primary"
                      )}
                      placeholder="Tu nombre"
                      disabled={loading}
                      aria-invalid={Boolean(fieldErrors.name)}
                      aria-describedby={fieldErrors.name ? "lead-name-error" : undefined}
                    />
                    {fieldErrors.name ? (
                      <p id="lead-name-error" className="mt-1.5 text-sm text-red-600">
                        {fieldErrors.name}
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <label
                      htmlFor="lead-email"
                      className="mb-1.5 block text-sm font-medium text-slate-700"
                    >
                      Correo electrónico
                    </label>
                    <input
                      id="lead-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setFieldErrors((f) => ({ ...f, email: undefined }));
                      }}
                      className={cn(
                        "h-12 w-full rounded-xl border px-4 text-base text-slate-900 outline-none ring-tuvia-primary/30 transition placeholder:text-slate-400 focus:ring-2",
                        fieldErrors.email
                          ? "border-red-300 focus:border-red-400 focus:ring-red-200"
                          : "border-slate-200 focus:border-tuvia-primary"
                      )}
                      placeholder="tu@correo.com"
                      disabled={loading}
                      aria-invalid={Boolean(fieldErrors.email)}
                      aria-describedby={fieldErrors.email ? "lead-email-error" : undefined}
                    />
                    {fieldErrors.email ? (
                      <p id="lead-email-error" className="mt-1.5 text-sm text-red-600">
                        {fieldErrors.email}
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <label
                      htmlFor="lead-phone"
                      className="mb-1.5 block text-sm font-medium text-slate-700"
                    >
                      WhatsApp
                    </label>
                    <input
                      id="lead-phone"
                      name="phone"
                      type="tel"
                      autoComplete="tel"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        setFieldErrors((f) => ({ ...f, phone: undefined }));
                      }}
                      className={cn(
                        "h-12 w-full rounded-xl border px-4 text-base text-slate-900 outline-none ring-tuvia-primary/30 transition placeholder:text-slate-400 focus:ring-2",
                        fieldErrors.phone
                          ? "border-red-300 focus:border-red-400 focus:ring-red-200"
                          : "border-slate-200 focus:border-tuvia-primary"
                      )}
                      placeholder="Ej. 55 1234 5678"
                      disabled={loading}
                      aria-invalid={Boolean(fieldErrors.phone)}
                      aria-describedby={fieldErrors.phone ? "lead-phone-error" : undefined}
                    />
                    {fieldErrors.phone ? (
                      <p id="lead-phone-error" className="mt-1.5 text-sm text-red-600">
                        {fieldErrors.phone}
                      </p>
                    ) : null}
                  </div>

                  {error ? (
                    <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                      {error}
                    </p>
                  ) : null}

                  <PrimaryButton
                    type="submit"
                    disabled={loading}
                    className="min-h-[52px] w-full rounded-full py-3.5 text-base"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="h-5 w-5 animate-spin" />
                        Enviando…
                      </>
                    ) : (
                      "Descargar plantilla gratis"
                    )}
                  </PrimaryButton>
                  <p className="text-center text-sm text-slate-500">
                    Gratis — sin compromiso
                  </p>
                </form>
              )}
            </div>
          </div>
        </section>

        {/* CTA final */}
        {!success ? (
          <section className="border-t border-slate-100 bg-slate-50 px-4 py-12 sm:px-6 sm:py-16">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-lg font-medium text-slate-800">
                ¿Listo para ordenar números en tu obra?
              </p>
              <button
                type="button"
                onClick={scrollToForm}
                className="mt-6 inline-flex min-h-[52px] w-full max-w-md items-center justify-center rounded-full bg-tuvia-primary px-8 py-3.5 text-base font-semibold text-white shadow-md transition hover:bg-tuvia-primary/90 sm:w-auto"
              >
                Descargar plantilla
              </button>
            </div>
          </section>
        ) : null}

        {/* FAQ */}
        <section className="px-4 py-14 sm:px-6 sm:py-20">
          <div className="mx-auto max-w-2xl">
            <h2 className="text-center text-2xl font-bold text-slate-900 sm:text-3xl">
              Preguntas frecuentes
            </h2>
            <FaqAccordion items={FAQ_ITEMS} />
          </div>
        </section>
      </main>

      <LandingFooter />
    </div>
  );
}

function FaqAccordion({
  items,
}: {
  items: { q: string; a: string }[];
}) {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <ul className="mt-10 space-y-3">
      {items.map((item, i) => {
        const isOpen = open === i;
        return (
          <li
            key={item.q}
            className="overflow-hidden rounded-xl border border-slate-200 bg-white"
          >
            <button
              type="button"
              onClick={() => setOpen(isOpen ? null : i)}
              className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left text-base font-semibold text-slate-900 sm:px-5"
            >
              {item.q}
              <ChevronDown
                className={cn(
                  "h-5 w-5 shrink-0 text-slate-500 transition",
                  isOpen && "rotate-180"
                )}
              />
            </button>
            {isOpen ? (
              <div className="border-t border-slate-100 px-4 pb-4 pt-0 text-sm leading-relaxed text-slate-600 sm:px-5 sm:text-base">
                <p className="pt-3">{item.a}</p>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
