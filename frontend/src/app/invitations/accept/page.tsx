"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";
import {
  PENDING_INVITE_TOKEN_KEY,
  buildAcceptInviteNextPath,
} from "@/lib/pendingInviteToken";

type AcceptState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "success"; orgName: string }
  | { kind: "error"; code: "wrong_account" | "expired" | "generic"; message?: string };

function AcceptInvitationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlToken = searchParams.get("token")?.trim() ?? "";

  const [inviteToken, setInviteToken] = useState<string>("");
  const [tokenResolved, setTokenResolved] = useState(false);
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);
  const [acceptState, setAcceptState] = useState<AcceptState>({ kind: "idle" });
  /** Evita doble envío; no usar acceptState en deps del efecto (al pasar a "loading" se re-ejecutaba el efecto y el cleanup dejaba cancelled=true). */
  const acceptStarted = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const stored = sessionStorage.getItem(PENDING_INVITE_TOKEN_KEY)?.trim() ?? "";
    if (urlToken) {
      sessionStorage.setItem(PENDING_INVITE_TOKEN_KEY, urlToken);
    }
    setInviteToken(urlToken || stored);
    setTokenResolved(true);
  }, [urlToken]);

  const nextPath = buildAcceptInviteNextPath(
    (urlToken || inviteToken || undefined) as string | undefined
  );

  useEffect(() => {
    const supabase = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );
    let cancelled = false;

    void (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (cancelled) return;
      setLoggedIn(!!user);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!tokenResolved) return;
    if (inviteToken === "" || loggedIn !== true) return;
    if (acceptStarted.current) return;
    acceptStarted.current = true;

    setAcceptState({ kind: "loading" });
    let cancelled = false;

    const redirectToDashboard = () => {
      void router.replace("/dashboard");
    };

    void (async () => {
      try {
        const res = await fetch("/api/invitations/accept", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: inviteToken }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          success?: boolean;
          organizationId?: string;
          message?: string;
          error?: string;
          code?: string;
        };

        if (cancelled) return;

        if (res.ok && data.success) {
          try {
            sessionStorage.removeItem(PENDING_INVITE_TOKEN_KEY);
          } catch {
            /* ignore */
          }

          let orgName = "la organización";
          if (data.organizationId) {
            try {
              const meRes = await fetch("/api/organizations/me", {
                credentials: "include",
                cache: "no-store",
              });
              if (meRes.ok) {
                const me = (await meRes.json()) as {
                  organizations?: Array<{ id: string; name?: string }>;
                };
                const match = me.organizations?.find(
                  (o) => o.id === data.organizationId
                );
                if (match?.name?.trim()) orgName = match.name.trim();
              }
            } catch {
              /* default orgName */
            }
          }

          setAcceptState({ kind: "success", orgName });
          redirectToDashboard();
          setTimeout(redirectToDashboard, 1500);
          return;
        }

        acceptStarted.current = false;

        if (res.status === 403) {
          setAcceptState({ kind: "error", code: "wrong_account" });
          return;
        }

        if (res.status === 404 || data.code === "INVITE_NOT_FOUND") {
          setAcceptState({
            kind: "error",
            code: "generic",
            message:
              data.message ??
              "Esta invitación ya no está disponible. Si ya aceptaste, entra al panel.",
          });
          return;
        }

        const msg = (data.message ?? "").toLowerCase();
        if (res.status === 410 || data.code === "INVITE_EXPIRED") {
          setAcceptState({ kind: "error", code: "expired" });
          return;
        }
        if (msg.includes("expirado") || msg.includes("expired")) {
          setAcceptState({ kind: "error", code: "expired" });
          return;
        }

        setAcceptState({
          kind: "error",
          code: "generic",
          message: data.message ?? data.error ?? `Error ${res.status}`,
        });
      } catch {
        if (!cancelled) {
          acceptStarted.current = false;
          setAcceptState({
            kind: "error",
            code: "generic",
            message: "Error de red",
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [tokenResolved, inviteToken, loggedIn, router]);

  if (!tokenResolved) {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-12 text-center text-sm text-tuvia-dark/60">
        Cargando…
      </div>
    );
  }

  if (inviteToken === "") {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-12">
        <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm text-center">
          <h1 className="text-xl font-semibold text-tuvia-dark">Enlace inválido</h1>
          <p className="mt-2 text-sm text-tuvia-dark/70">
            Falta el token de invitación. Usa el enlace que recibiste por correo.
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

  if (loggedIn === false) {
    const loginHref = `/login?next=${encodeURIComponent(nextPath)}`;
    const registerHref = `/register?next=${encodeURIComponent(nextPath)}`;
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-12">
        <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-xl font-semibold text-tuvia-dark">
            Invitación a Tuvia
          </h1>
          <p className="mt-2 text-sm text-tuvia-dark/70">
            Para aceptar, inicia sesión o crea una cuenta con el mismo correo al que
            llegó la invitación.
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

  if (loggedIn === null) {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-12 text-center text-sm text-tuvia-dark/60">
        Cargando…
      </div>
    );
  }

  if (acceptState.kind === "loading") {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-12 text-center text-sm text-tuvia-dark/60">
        Aceptando invitación…
      </div>
    );
  }

  if (acceptState.kind === "success") {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-12">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-8 text-center shadow-sm">
          <h1 className="text-xl font-semibold text-tuvia-dark">
            ¡Bienvenido a {acceptState.orgName}!
          </h1>
          <p className="mt-2 text-sm text-tuvia-dark/70">
            Redirigiendo al panel…
          </p>
        </div>
      </div>
    );
  }

  if (acceptState.kind === "error") {
    if (acceptState.code === "wrong_account") {
      return (
        <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-12">
          <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-8 text-center shadow-sm">
            <p className="text-sm text-tuvia-dark">
              Este enlace no es válido para tu cuenta. Verifica que iniciaste sesión con
              el email correcto.
            </p>
            <Link
              href={`/login?next=${encodeURIComponent(nextPath)}`}
              className="mt-6 inline-block text-sm font-medium text-tuvia-primary hover:underline"
            >
              Cambiar de cuenta
            </Link>
          </div>
        </div>
      );
    }
    if (acceptState.code === "expired") {
      return (
        <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-12">
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <p className="text-sm text-tuvia-dark">
              Esta invitación ha expirado. Pide al administrador que te envíe una nueva.
            </p>
          </div>
        </div>
      );
    }
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-12">
        <div className="rounded-xl border border-red-200 bg-red-50/80 p-8 text-center shadow-sm">
          <p className="text-sm text-red-800">
            {acceptState.message ?? "No se pudo aceptar la invitación."}
          </p>
          <Link
            href="/dashboard"
            className="mt-6 inline-block text-sm font-medium text-tuvia-primary hover:underline"
          >
            Ir al panel
          </Link>
        </div>
      </div>
    );
  }

  return null;
}

export default function AcceptInvitationPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-12 text-center text-sm text-tuvia-dark/60">
          Cargando…
        </div>
      }
    >
      <AcceptInvitationContent />
    </Suspense>
  );
}
