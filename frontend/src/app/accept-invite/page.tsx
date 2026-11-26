"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";
import {
  PENDING_INVITE_TOKEN_KEY,
  buildAcceptInviteNextPath,
} from "@/lib/pendingInviteToken";

function AcceptInviteContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [phase, setPhase] = useState<
    "loading" | "need_auth" | "error" | "invalid"
  >("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  /** Ruta `next` hacia login/registro: incluye `?token=` si existe (pestañas distintas, refresco). */
  const [authNextPath, setAuthNextPath] = useState(() =>
    buildAcceptInviteNextPath(
      searchParams.get("token")?.trim() || undefined
    )
  );

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const urlToken = searchParams.get("token")?.trim() ?? "";
      if (typeof window !== "undefined" && urlToken) {
        sessionStorage.setItem(PENDING_INVITE_TOKEN_KEY, urlToken);
      }

      const storedToken =
        typeof window !== "undefined"
          ? sessionStorage.getItem(PENDING_INVITE_TOKEN_KEY)?.trim() ?? ""
          : "";
      const effectiveToken = urlToken || storedToken;

      if (typeof window !== "undefined") {
        setAuthNextPath(buildAcceptInviteNextPath(effectiveToken || null));
      }

      if (!effectiveToken) {
        if (!cancelled) {
          setPhase("invalid");
          setErrorMessage(null);
        }
        return;
      }

      const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      );

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (cancelled) return;

      if (!user) {
        setPhase("need_auth");
        return;
      }

      if (cancelled) return;
      /* Con sesión: ir directo a aceptar por token (sin resolve-token / id). */
      router.replace(buildAcceptInviteNextPath(effectiveToken));
    })();

    return () => {
      cancelled = true;
    };
  }, [searchParams, router]);

  const loginHref = `/login?next=${encodeURIComponent(authNextPath)}`;
  const registerHref = `/register?next=${encodeURIComponent(authNextPath)}`;

  if (phase === "need_auth") {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-12">
        <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-xl font-semibold text-tuvia-dark">
            Invitación a Tuvia
          </h1>
          <p className="mt-2 text-sm text-tuvia-dark/70">
            Para unirte a la organización, inicia sesión o crea una cuenta con el
            mismo correo al que llegó la invitación.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <Link
              href={loginHref}
              className="inline-flex justify-center rounded-lg bg-tuvia-primary px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-tuvia-primary/90"
            >
              Iniciar sesión
            </Link>
            <Link
              href={registerHref}
              className="inline-flex justify-center rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-tuvia-dark transition hover:bg-slate-50"
            >
              Crear cuenta
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "invalid") {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-12">
        <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm text-center">
          <h1 className="text-xl font-semibold text-tuvia-dark">
            Enlace inválido
          </h1>
          <p className="mt-2 text-sm text-tuvia-dark/70">
            Falta el token de invitación. Abre el enlace del correo o pide uno
            nuevo.
          </p>
          <Link
            href="/login"
            className="mt-6 inline-block text-sm font-medium text-tuvia-primary hover:underline"
          >
            Ir a iniciar sesión
          </Link>
        </div>
      </div>
    );
  }

  if (phase === "error" && errorMessage) {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-12">
        <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm text-center">
          <h1 className="text-xl font-semibold text-tuvia-dark">
            No se pudo usar esta invitación
          </h1>
          <p className="mt-2 text-sm text-tuvia-dark/70">{errorMessage}</p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link
              href="/dashboard"
              className="inline-block text-sm font-medium text-tuvia-primary hover:underline"
            >
              Ir al panel
            </Link>
            <Link
              href="/login"
              className="inline-block text-sm font-medium text-tuvia-dark/70 hover:underline"
            >
              Iniciar sesión
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-12 text-center text-sm text-tuvia-dark/60">
      Preparando tu invitación…
    </div>
  );
}

export default function AcceptInvitePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-12 text-center text-sm text-tuvia-dark/60">
          Cargando…
        </div>
      }
    >
      <AcceptInviteContent />
    </Suspense>
  );
}
