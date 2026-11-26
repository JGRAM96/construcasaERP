"use client";

import { useState } from "react";
import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { createClient } from "@/lib/supabaseClient";
import { error as logError } from "@/lib/logger";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const supabase = createClient();
      const origin =
        typeof window !== "undefined" ? window.location.origin : "";
      const redirectTo = `${origin}/auth/callback?next=${encodeURIComponent("/auth/update-password")}`;

      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        { redirectTo }
      );

      if (resetError) {
        setError(resetError.message);
        setLoading(false);
        return;
      }

      setSent(true);
    } catch (err) {
      logError("[ForgotPassword] Unexpected error:", err);
      setError("No se pudo enviar el correo. Intenta de nuevo.");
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
              Recuperar contraseña
            </h1>
            <p className="mt-2 text-tuvia-dark/70">
              Si los datos coinciden con una cuenta, recibirás un correo con un
              enlace para restablecer tu contraseña.
            </p>

            {sent ? (
              <div className="mt-8 space-y-4">
                <div className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-900">
                  Revisa tu bandeja de entrada (y spam). El enlace caduca en unos
                  minutos.
                </div>
                <Link
                  href="/login"
                  className="inline-block text-sm font-medium text-tuvia-primary hover:text-tuvia-primary/80"
                >
                  Volver al inicio de sesión
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-8 space-y-5">
                <div>
                  <label
                    htmlFor="email"
                    className="block text-sm font-medium text-tuvia-dark"
                  >
                    Correo electrónico
                  </label>
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-4 py-2.5 text-tuvia-dark focus:border-tuvia-primary focus:ring-1 focus:ring-tuvia-primary outline-none"
                    placeholder="tu@email.com"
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
                  {loading ? "Enviando…" : "Enviar enlace"}
                </button>
              </form>
            )}

            {!sent && (
              <p className="mt-6 text-center text-sm text-tuvia-dark/70">
                <Link
                  href="/login"
                  className="font-medium text-tuvia-primary hover:text-tuvia-primary/80"
                >
                  Volver al inicio de sesión
                </Link>
              </p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
