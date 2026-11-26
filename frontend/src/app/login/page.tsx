"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Logo } from "@/components/ui/Logo";
import { createClient } from "@/lib/supabaseClient";
import { log, warn, error as logError } from "@/lib/logger";
import { persistInviteTokenFromNextParam } from "@/lib/pendingInviteToken";
import { INTERNAL_MODE } from "@/lib/internalMode";

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/dashboard";
  return raw;
}

/** Sin getSession/getUser al montar: el middleware ya redirige si hay sesión. */
function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const searchParams = useSearchParams();
  const recoveryError =
    searchParams.get("error") === "recovery"
      ? "El enlace de recuperación expiró o no es válido. Solicita uno nuevo."
      : null;
  const passwordUpdated =
    searchParams.get("passwordUpdated") === "1"
      ? "Contraseña actualizada. Ya puedes iniciar sesión."
      : null;

  useEffect(() => {
    persistInviteTokenFromNextParam(searchParams.get("next"));
  }, [searchParams]);

  const nextParam = searchParams.get("next");
  const registerHref =
    nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
      ? `/register?next=${encodeURIComponent(nextParam)}`
      : "/register";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const supabase = createClient();
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      log("[Login] Supabase response:", {
        hasUser: !!data?.user,
        hasSession: !!data?.session,
        error: signInError?.message,
      });

      if (signInError) {
        warn("[Login] SignIn error:", signInError);
        setError(signInError.message);
        setLoading(false);
        return;
      }

      if (!data?.session) {
        warn("[Login] No session after signIn");
        setError("No se pudo iniciar sesión. Intenta de nuevo.");
        setLoading(false);
        return;
      }

      const dest = safeNextPath(searchParams.get("next"));
      log("[Login] Success, full navigation to", dest);
      window.location.href = dest;
    } catch (err) {
      logError("[Login] Unexpected error:", err);
      setError("Error al iniciar sesión");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-tuvia-light flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo variant="navbar" href="/login" />
          {!INTERNAL_MODE ? (
            <Link href={registerHref} className="text-sm font-medium text-tuvia-dark/70 hover:text-tuvia-dark">
              Crear cuenta
            </Link>
          ) : null}
        </div>
      </header>
      <main className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="rounded-lg bg-white p-8 shadow-sm">
            <h1 className="text-2xl font-bold text-tuvia-dark">Iniciar sesión</h1>
            <p className="mt-2 text-tuvia-dark/70">Accede a tu cuenta para gestionar tus contratos</p>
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
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-4 py-2.5 text-tuvia-dark focus:border-tuvia-primary focus:ring-1 focus:ring-tuvia-primary outline-none"
                  placeholder="••••••••"
                />
              </div>
              <div className="text-right">
                <Link
                  href="/forgot-password"
                  className="text-sm font-medium text-tuvia-primary hover:text-tuvia-primary/80"
                >
                  ¿Olvidaste tu contraseña?
                </Link>
              </div>
              {passwordUpdated && (
                <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
                  {passwordUpdated}
                </div>
              )}
              {(recoveryError || error) && (
                <div className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
                  {error ?? recoveryError}
                </div>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-tuvia-primary py-3 font-semibold text-white shadow-sm transition hover:bg-tuvia-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? "Iniciando sesión…" : "Iniciar sesión"}
              </button>
            </form>
            {INTERNAL_MODE ? (
              <p className="mt-6 text-center text-sm text-tuvia-dark/70">
                Acceso solo por invitación de Construcasa.
              </p>
            ) : (
              <p className="mt-6 text-center text-sm text-tuvia-dark/70">
                ¿No tienes cuenta?{" "}
                <Link href={registerHref} className="font-medium text-tuvia-primary hover:text-tuvia-primary/80">
                  Crear cuenta
                </Link>
              </p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-tuvia-light text-tuvia-dark/60">
          Cargando…
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
