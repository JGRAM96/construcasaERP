"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, Loader2 } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";

type MeResponse = {
  organizations?: Array<{ id: string; subscriptionStatus: string | null }>;
};

const POLL_INTERVAL_MS = 2000;
const MAX_ATTEMPTS = 10;
const WELCOME_MS = 1500;

type Phase = "processing" | "welcome" | "timeout";

async function fetchOrganizationsMe(): Promise<MeResponse | null> {
  const res = await fetch("/api/organizations/me", {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });
  if (!res.ok) return null;
  try {
    return (await res.json()) as MeResponse;
  } catch {
    return null;
  }
}

function isActiveSubscription(status: string | null | undefined): boolean {
  return status === "active" || status === "trialing";
}

export function BillingSuccessFlow() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [phase, setPhase] = useState<Phase>("processing");
  const attemptRef = useRef(0);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const welcomeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    void fetch("/api/org-gate/clear", { method: "POST", credentials: "include" });
  }, []);

  useEffect(() => {
    let cancelled = false;

    function clearPollTimer() {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    }

    async function pollOnce() {
      if (cancelled) return;

      const data = await fetchOrganizationsMe();
      const st = data?.organizations?.[0]?.subscriptionStatus ?? null;

      if (isActiveSubscription(st)) {
        clearPollTimer();
        setPhase("welcome");
        welcomeTimeoutRef.current = setTimeout(() => {
          if (cancelled) return;
          router.refresh();
          router.push("/dashboard");
        }, WELCOME_MS);
        return;
      }

      attemptRef.current += 1;
      if (attemptRef.current >= MAX_ATTEMPTS) {
        clearPollTimer();
        setPhase("timeout");
        return;
      }

      timeoutRef.current = setTimeout(() => void pollOnce(), POLL_INTERVAL_MS);
    }

    async function run() {
      const sessionId = searchParams.get("session_id");
      if (sessionId?.trim()) {
        let orgId: string | null = null;
        try {
          orgId = localStorage.getItem("checkout_org_id");
        } catch {
          orgId = null;
        }
        if (orgId?.trim()) {
          try {
            await apiClient.get(
              `/billing/confirm-session?session_id=${encodeURIComponent(sessionId.trim())}`,
              getApiOptions(orgId.trim())
            );
            try {
              localStorage.removeItem("checkout_org_id");
            } catch {
              /* ignore */
            }
          } catch {
            // El polling sigue como respaldo
          }
        }
      }
      if (cancelled) return;
      void pollOnce();
    }

    void run();

    return () => {
      cancelled = true;
      clearPollTimer();
      if (welcomeTimeoutRef.current) {
        clearTimeout(welcomeTimeoutRef.current);
        welcomeTimeoutRef.current = null;
      }
    };
  }, [router, searchParams]);

  if (phase === "welcome") {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-slate-200 bg-white p-10 text-center shadow-sm">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <Check className="h-9 w-9" strokeWidth={2.5} aria-hidden />
        </div>
        <h1 className="mt-6 text-xl font-semibold text-tuvia-dark">
          ¡Listo! Bienvenido a Tuvia
        </h1>
      </div>
    );
  }

  if (phase === "timeout") {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-slate-200 bg-white p-10 text-center shadow-sm">
        <p className="text-sm text-tuvia-dark/80">
          Tu pago fue procesado. Si la app no carga en unos segundos, recarga la página.
        </p>
        <button
          type="button"
          onClick={() => {
            window.location.assign("/dashboard");
          }}
          className="mt-6 w-full rounded-lg bg-tuvia-primary py-3 text-sm font-semibold text-white hover:bg-tuvia-primary/90"
        >
          Ir al dashboard
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md rounded-xl border border-slate-200 bg-white p-10 text-center shadow-sm">
      <div className="flex justify-center">
        <Loader2
          className="h-10 w-10 animate-spin text-tuvia-primary"
          aria-hidden
        />
      </div>
      <h1 className="mt-6 text-lg font-semibold text-tuvia-dark">
        Procesando tu suscripción…
      </h1>
      <p className="mt-2 text-sm text-tuvia-dark/60">
        Estamos confirmando tu pago con el servidor. Suele tardar solo unos segundos.
      </p>
    </div>
  );
}
