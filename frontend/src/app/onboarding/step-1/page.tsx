"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabaseClient";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import {
  clearDemoContext,
  readDemoContextForActivation,
  resolvePostDemoOnboardingPath,
} from "@/lib/tuviaDemoContext";
import { INTERNAL_MODE } from "@/lib/internalMode";

type MeOrg = {
  id: string;
  name: string;
  onboardingCompleted?: boolean;
};

async function redirectFromDemoContextIfPresent(
  organizationId: string,
  router: ReturnType<typeof useRouter>
): Promise<boolean> {
  const demoCtx = readDemoContextForActivation();
  if (!demoCtx) return false;
  try {
    const projectsRes = await apiClient.get<{
      projects: Array<{ id: string }>;
    }>("/projects", getApiOptions(organizationId));
    const firstId = projectsRes.projects?.[0]?.id ?? null;
    const dest = resolvePostDemoOnboardingPath(demoCtx.screen, firstId);
    clearDemoContext();
    router.replace(dest);
    return true;
  } catch {
    return false;
  }
}

export default function OnboardingStep1Page() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [orgId, setOrgId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await apiClient.get<{ organizations: MeOrg[] }>(
          "/organizations/me"
        );
        const list = data.organizations ?? [];
        const first = list[0];
        if (cancelled) return;
        if (!first?.id) {
          setOrgId(null);
          setName("");
          setLoading(false);
          return;
        }
        setOrgId(first.id);
        if (first.onboardingCompleted) {
          const redirected = await redirectFromDemoContextIfPresent(
            first.id,
            router
          );
          if (!redirected) {
            router.replace(INTERNAL_MODE ? "/dashboard" : "/onboarding/choose-plan");
          }
          setLoading(false);
          return;
        }
        setName(first.name?.replace(/^Empresa de\s+/i, "") ?? "");
      } catch (e) {
        if (!cancelled) {
          setError(
            e instanceof Error ? e.message : "No se pudo cargar tu empresa"
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 100) {
      setError("El nombre debe tener entre 2 y 100 caracteres.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      let activeOrgId = orgId;
      if (!activeOrgId) {
        const created = await apiClient.post<{
          id: string;
          name: string;
        }>("/organizations", { name: trimmed });
        if (!created?.id) {
          setError("No se pudo crear la organización. Intenta de nuevo.");
          return;
        }
        activeOrgId = created.id;
        setOrgId(created.id);
      }

      const res = await fetch(
        `/api/organizations/${encodeURIComponent(activeOrgId)}/complete-onboarding`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: trimmed }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(
          data.message ||
            data.error ||
            `No se pudo guardar (${res.status})`
        );
        return;
      }
      await createClient().auth.refreshSession();
      router.refresh();

      const redirected = await redirectFromDemoContextIfPresent(
        activeOrgId,
        router
      );
      if (!redirected) {
        router.push(INTERNAL_MODE ? "/dashboard" : "/onboarding/choose-plan");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm text-center text-tuvia-dark/60">
        Cargando…
      </div>
    );
  }

  return (
    <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
      <h1 className="text-2xl font-bold text-tuvia-dark">
        ¿Cómo se llama tu empresa?
      </h1>
      <form onSubmit={handleSubmit} className="mt-8 space-y-5">
        <div>
          <label
            htmlFor="nombre"
            className="block text-sm font-medium text-tuvia-dark"
          >
            Nombre
          </label>
          <p className="mt-1 text-xs text-tuvia-dark/55">
            Este será el nombre de tu organización en Tuvia.
          </p>
          <input
            id="nombre"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-tuvia-dark placeholder:text-slate-400 focus:border-tuvia-primary focus:outline-none focus:ring-2 focus:ring-tuvia-primary/20"
            placeholder="Ej. Constructora del Centro SA de CV"
            minLength={2}
            maxLength={100}
            required
            autoComplete="organization"
          />
        </div>
        {error ? (
          <p className="text-sm text-red-600" role="alert">
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={saving || !name.trim()}
          className="w-full rounded-lg bg-tuvia-primary py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-tuvia-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "Guardando…" : "Continuar"}
        </button>
      </form>
    </div>
  );
}
