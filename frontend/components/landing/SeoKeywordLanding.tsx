import Link from "next/link";
import { CheckCircle2, MessageCircle } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { buildWhatsAppUrl } from "./landingConstants";

export type SeoKeywordLandingProps = {
  eyebrow: string;
  title: string;
  description: string;
  problemTitle: string;
  problems: string[];
  solutionTitle: string;
  solution: string;
  modules: Array<{ title: string; body: string }>;
  finalCta: string;
};

export function SeoKeywordLanding({
  eyebrow,
  title,
  description,
  problemTitle,
  problems,
  solutionTitle,
  solution,
  modules,
  finalCta,
}: SeoKeywordLandingProps) {
  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-slate-200/70 bg-white px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <Logo variant="navbar" href="/" className="h-8 w-[120px]" />
          <div className="flex items-center gap-3">
            <Link href="/" className="hidden text-sm font-medium text-slate-600 hover:text-tuvia-primary sm:inline">
              Inicio
            </Link>
            <Link
              href="/demo-access"
              className="rounded-full bg-tuvia-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-tuvia-primary/90"
            >
              Ver demo
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="px-4 py-20 sm:px-6 sm:py-28">
          <div className="mx-auto max-w-5xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-tuvia-primary">
              {eyebrow}
            </p>
            <h1 className="mt-5 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
              {title}
            </h1>
            <p className="mx-auto mt-6 max-w-3xl text-lg leading-relaxed text-slate-600 sm:text-xl">
              {description}
            </p>
            <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                href="/demo-access"
                className="inline-flex items-center justify-center rounded-full bg-tuvia-primary px-8 py-4 text-base font-semibold text-white shadow-lg shadow-tuvia-primary/20 transition hover:bg-tuvia-primary/90"
              >
                Ver demo con datos de obra
              </Link>
              <a
                href={buildWhatsAppUrl("quickQuestion")}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-7 py-4 text-base font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <MessageCircle className="h-4 w-4 text-[#25D366]" />
                Hablar por WhatsApp
              </a>
            </div>
          </div>
        </section>

        <section className="bg-slate-50 px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-2">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wider text-red-600">
                El problema
              </p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
                {problemTitle}
              </h2>
              <div className="mt-6 space-y-3">
                {problems.map((problem) => (
                  <div key={problem} className="flex gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/80">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />
                    <p className="text-sm leading-relaxed text-slate-700">{problem}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
              <p className="text-sm font-semibold uppercase tracking-wider text-tuvia-primary">
                La solución
              </p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
                {solutionTitle}
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate-600">{solution}</p>
              <p className="mt-6 rounded-2xl bg-amber-50 p-4 text-sm leading-relaxed text-amber-900">
                Tuvia no reemplaza contabilidad, CFDI, IMSS ni asesoría legal. Ordena la operación
                para que tengas números claros antes de decidir.
              </p>
            </div>
          </div>
        </section>

        <section className="px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto max-w-6xl">
            <h2 className="text-center text-3xl font-bold tracking-tight text-slate-900">
              Qué puedes controlar desde Tuvia
            </h2>
            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {modules.map((module) => (
                <article key={module.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h3 className="text-lg font-semibold text-slate-900">{module.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{module.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="px-4 pb-24 sm:px-6">
          <div className="mx-auto max-w-4xl rounded-3xl bg-slate-950 px-6 py-14 text-center text-white sm:px-10">
            <h2 className="text-3xl font-bold tracking-tight">{finalCta}</h2>
            <p className="mx-auto mt-4 max-w-2xl text-slate-300">
              Revisa una demo con datos de obra y decide si Tuvia encaja con tu operación actual.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                href="/demo-access"
                className="inline-flex items-center justify-center rounded-full bg-white px-8 py-3.5 text-sm font-semibold text-slate-950 transition hover:bg-slate-100"
              >
                Ver demo con datos de obra
              </Link>
              <Link
                href="/"
                className="inline-flex items-center justify-center rounded-full border border-white/30 px-8 py-3.5 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                Volver a Tuvia
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
