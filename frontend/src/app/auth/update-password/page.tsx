"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/ui/Logo";
import { createClient } from "@/lib/supabaseClient";
import { error as logError } from "@/lib/logger";

export default function UpdatePasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [hasSession, setHasSession] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = createClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!cancelled) {
          setHasSession(!!session);
        }
      } catch (err) {
        logError("[UpdatePassword] getSession error:", err);
        if (!cancelled) setHasSession(false);
      } finally {
        if (!cancelled) setCheckingSession(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (password !== confirm) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({
        password,
      });

      if (updateError) {
        setError(updateError.message);
        setLoading(false);
        return;
      }

      await supabase.auth.signOut();
      router.replace("/login?passwordUpdated=1");
      router.refresh();
    } catch (err) {
      logError("[UpdatePassword] Unexpected error:", err);
      setError("No se pudo actualizar la contraseña. Intenta de nuevo.");
    } finally {
      setLoading(false);
    }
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
      <main className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="rounded-lg bg-white p-8 shadow-sm">
            <h1 className="text-2xl font-bold text-tuvia-dark">
              Nueva contraseña
            </h1>
            <p className="mt-2 text-tuvia-dark/70">
              Elige una contraseña segura para tu cuenta.
            </p>

            {checkingSession ? (
              <p className="mt-8 text-sm text-tuvia-dark/60">Cargando…</p>
            ) : !hasSession ? (
              <div className="mt-8 space-y-4">
                <div className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
                  Este enlace ya no es válido o expiró. Solicita uno nuevo desde
                  recuperar contraseña.
                </div>
                <Link
                  href="/forgot-password"
                  className="inline-block text-sm font-medium text-tuvia-primary hover:text-tuvia-primary/80"
                >
                  Solicitar nuevo enlace
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-8 space-y-5">
                <div>
                  <label
                    htmlFor="password"
                    className="block text-sm font-medium text-tuvia-dark"
                  >
                    Nueva contraseña
                  </label>
                  <input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-4 py-2.5 text-tuvia-dark focus:border-tuvia-primary focus:ring-1 focus:ring-tuvia-primary outline-none"
                    placeholder="Mínimo 8 caracteres"
                  />
                </div>
                <div>
                  <label
                    htmlFor="confirm"
                    className="block text-sm font-medium text-tuvia-dark"
                  >
                    Confirmar contraseña
                  </label>
                  <input
                    id="confirm"
                    type="password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-4 py-2.5 text-tuvia-dark focus:border-tuvia-primary focus:ring-1 focus:ring-tuvia-primary outline-none"
                    placeholder="Repite la contraseña"
                  />
                </div>
                {error && (
                  <div className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
                    {error}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-lg bg-tuvia-primary py-3 font-semibold text-white shadow-sm transition hover:bg-tuvia-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? "Guardando…" : "Guardar contraseña"}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
