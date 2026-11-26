"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Logo } from "@/components/ui/Logo";
import { createClient } from "@/lib/supabaseClient";
import { log, warn, error as logError } from "@/lib/logger";
import { persistInviteTokenFromNextParam } from "@/lib/pendingInviteToken";
import { persistDemoContextFromSearchParams } from "@/lib/tuviaDemoContext";
import { readDemoLeadLocal } from "@/lib/demoLeadGate";

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/dashboard";
  return raw;
}

function RegisterForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const searchParams = useSearchParams();

  useEffect(() => {
    persistInviteTokenFromNextParam(searchParams.get("next"));
  }, [searchParams]);

  useEffect(() => {
    persistDemoContextFromSearchParams({
      source: searchParams.get("source"),
      screen: searchParams.get("screen"),
    });
  }, [searchParams]);

  useEffect(() => {
    const q = searchParams.get("email");
    if (typeof q === "string" && q.includes("@")) {
      setEmail(q.trim());
      return;
    }
    const lead = readDemoLeadLocal();
    if (lead?.email) setEmail(lead.email);
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setLoading(true);

    try {
      const supabase = createClient();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
      });

      log("[Register] Supabase response:", {
        hasUser: !!data?.user,
        hasSession: !!data?.session,
        error: signUpError?.message,
      });

      if (signUpError) {
        warn("[Register] SignUp error:", signUpError);
        setError(signUpError.message);
        setLoading(false);
        return;
      }

      if (!data?.session) {
        log("[Register] No session (email confirmation may be required)");
        setInfoMessage(
          "Cuenta creada. Si tienes confirmación por correo habilitada, revisa tu correo antes de iniciar sesión."
        );
        setLoading(false);
        return;
      }

      const dest = safeNextPath(searchParams.get("next"));
      log("[Register] Success, full navigation to", dest);
      window.location.href = dest;
    } catch (err) {
      logError("[Register] Unexpected error:", err);
      setError("Error al crear la cuenta");
    } finally {
      setLoading(false);
    }
  };

  const nextParam = searchParams.get("next");
  const loginHref =
    nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
      ? `/login?next=${encodeURIComponent(nextParam)}`
      : "/login";

  return (
    <div className="min-h-screen bg-tuvia-light flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo variant="navbar" href="/" />
          <Link href={loginHref} className="text-sm font-medium text-tuvia-dark/70 hover:text-tuvia-dark">
            Iniciar sesión
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="rounded-lg bg-white p-8 shadow-sm">
            <h1 className="text-2xl font-bold text-tuvia-dark">Crear cuenta</h1>
            <p className="mt-2 text-tuvia-dark/70">
              Empieza a generar contratos profesionales en minutos
            </p>
            <form onSubmit={handleSubmit} className="mt-8 space-y-5">
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-tuvia-dark">
                  Correo electrónico
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-4 py-2.5 text-tuvia-dark focus:border-tuvia-primary focus:ring-1 focus:ring-tuvia-primary outline-none"
                  placeholder="tu@email.com"
                />
              </div>
              <div>
                <label htmlFor="password" className="block text-sm font-medium text-tuvia-dark">
                  Contraseña
                </label>
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-4 py-2.5 text-tuvia-dark focus:border-tuvia-primary focus:ring-1 focus:ring-tuvia-primary outline-none"
                  placeholder="Mínimo 8 caracteres"
                />
              </div>
              {error && (
                <div className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
                  {error}
                </div>
              )}
              {infoMessage && (
                <div className="rounded-lg bg-blue-50 p-3 text-sm text-blue-700">
                  {infoMessage}
                </div>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-tuvia-secondary py-3 font-semibold text-white shadow-sm transition hover:bg-tuvia-secondary/90 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? "Creando cuenta…" : "Crear mi cuenta gratis"}
              </button>
            </form>
            <p className="mt-6 text-center text-sm text-tuvia-dark/70">
              ¿Ya tienes cuenta?{" "}
              <Link href={loginHref} className="font-medium text-tuvia-primary hover:text-tuvia-primary/80">
                Iniciar sesión
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-tuvia-light text-tuvia-dark/60">
          Cargando…
        </div>
      }
    >
      <RegisterForm />
    </Suspense>
  );
}
