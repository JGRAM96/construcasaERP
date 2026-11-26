"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { postDemoRequest } from "@/lib/demoRequestApi";

function DemoAccessForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (localStorage.getItem("demo_lead")) {
      router.replace("/demo");
    }
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName || !trimmedEmail.includes("@")) {
      setError("Introduce un nombre y un correo válido.");
      return;
    }

    setLoading(true);
    try {
      localStorage.setItem(
        "demo_lead",
        JSON.stringify({ name: trimmedName, email: trimmedEmail })
      );
    } catch {
      setError("No se pudo guardar localmente. Prueba otro navegador o modo.");
      setLoading(false);
      return;
    }

    void postDemoRequest({
      name: trimmedName,
      email: trimmedEmail,
      source: "demo-access",
      leadType: "demo_gate",
    }).catch(() => {});

    router.push("/demo");
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-tuvia-light flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo variant="navbar" href="/" />
          <Link
            href="/login"
            className="text-sm font-medium text-tuvia-dark/70 hover:text-tuvia-dark"
          >
            Iniciar sesión
          </Link>
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="rounded-lg bg-white p-8 shadow-sm">
            <h1 className="text-2xl font-bold text-tuvia-dark leading-snug">
              Ve cómo controlar una obra sin perder dinero
            </h1>
            <p className="mt-3 text-sm text-tuvia-dark/70 leading-relaxed">
              Accede a una demo real con asistencias, nómina y costos ya calculados.
            </p>
            <ul className="mt-5 space-y-2.5 text-sm text-tuvia-dark/85">
              {[
                "Control de asistencia diaria",
                "Nómina automática sin errores",
                "Costos reales de obra",
              ].map((line) => (
                <li key={line} className="flex gap-2.5">
                  <Check
                    className="mt-0.5 h-4 w-4 shrink-0 text-tuvia-primary"
                    strokeWidth={2.5}
                    aria-hidden
                  />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
            <p className="mt-5 text-center text-sm font-medium text-tuvia-dark">
              Acceso inmediato — sin tarjeta
            </p>
            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              <div>
                <label
                  htmlFor="demo-access-name"
                  className="block text-sm font-medium text-tuvia-dark"
                >
                  Nombre
                </label>
                <input
                  id="demo-access-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-4 py-2.5 text-tuvia-dark outline-none focus:border-tuvia-primary focus:ring-1 focus:ring-tuvia-primary"
                  placeholder="Tu nombre"
                />
              </div>
              <div>
                <label
                  htmlFor="demo-access-email"
                  className="block text-sm font-medium text-tuvia-dark"
                >
                  Correo
                </label>
                <input
                  id="demo-access-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-4 py-2.5 text-tuvia-dark outline-none focus:border-tuvia-primary focus:ring-1 focus:ring-tuvia-primary"
                  placeholder="tu@email.com"
                />
              </div>
              {error ? (
                <div className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
                  {error}
                </div>
              ) : null}
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-tuvia-secondary py-3 font-semibold text-white shadow-sm transition hover:bg-tuvia-secondary/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? "Abriendo…" : "Ver demo ahora"}
              </button>
            </form>
            <p className="mt-5 text-center text-xs text-tuvia-dark/55">
              Trial de 14 días al crear tu cuenta.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function DemoAccessPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-tuvia-light text-tuvia-dark/60">
          Cargando…
        </div>
      }
    >
      <DemoAccessForm />
    </Suspense>
  );
}
