/**
 * Contexto post-demo para activación tras registro/onboarding.
 * Clave acordada: `tuvia_demo_context`.
 */

export const DEMO_CONTEXT_STORAGE_KEY = "tuvia_demo_context";

export type TuviaDemoContext = {
  source: string;
  screen: string;
};

export function persistDemoContextFromSearchParams(params: {
  source: string | null;
  screen: string | null;
}): void {
  if (typeof window === "undefined") return;
  const source = params.source ?? "";
  const screen = params.screen ?? "";
  if (!source && !screen) return;
  try {
    const payload: TuviaDemoContext = { source, screen };
    window.localStorage.setItem(DEMO_CONTEXT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    /* storage lleno o modo privado */
  }
}

/** Solo aplica redirección si el usuario vino explícitamente desde rutas `/demo/*`. */
export function readDemoContextForActivation(): TuviaDemoContext | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DEMO_CONTEXT_STORAGE_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw) as Partial<TuviaDemoContext>;
    if (typeof o.screen !== "string" || !o.screen.startsWith("/demo")) {
      return null;
    }
    return {
      source: typeof o.source === "string" ? o.source : "",
      screen: o.screen,
    };
  } catch {
    return null;
  }
}

export function clearDemoContext(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(DEMO_CONTEXT_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Mapea la pantalla demo → ruta real tras onboarding.
 * Nota: en la app no existe `/projects/[id]/payroll`; la nómina vive en `/payroll`.
 * No existe `/projects/[id]/financial`; el tablero financiero global es `/financial`.
 */
export function resolvePostDemoOnboardingPath(
  demoScreen: string,
  firstProjectId: string | null
): string {
  if (
    demoScreen === "/demo/payroll" ||
    demoScreen.startsWith("/demo/payroll/")
  ) {
    return "/payroll";
  }

  if (demoScreen === "/demo/financial") {
    return "/financial";
  }

  if (/^\/demo\/projects\/[^/]+\/attendance/.test(demoScreen)) {
    if (firstProjectId) {
      return `/projects/${firstProjectId}/attendance`;
    }
    return "/dashboard";
  }

  /** Ruta hipotética si enlazan sin id de proyecto en la demo */
  if (demoScreen === "/demo/attendance" && firstProjectId) {
    return `/projects/${firstProjectId}/attendance`;
  }

  return "/dashboard";
}
