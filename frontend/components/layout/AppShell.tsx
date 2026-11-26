"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useState, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { Sidebar } from "@/components/ui/Sidebar";
import { Topbar } from "@/components/ui/Topbar";
import { OfflineSyncIndicator } from "@/components/OfflineSyncIndicator";
import { PlanUpgradeModalHost } from "@/components/plan/PlanUpgradeModalHost";
import { PlanFeatureLockedToastHost } from "@/components/plan/PlanFeatureLockedToastHost";
import { OnboardingChecklist } from "@/components/onboarding/OnboardingChecklist";
import { SubscriptionReadOnlyBanner } from "@/components/subscription/SubscriptionReadOnlyBanner";
import { WelcomeSeedNoticeBanner } from "@/components/subscription/WelcomeSeedNoticeBanner";
import { TrialBanner } from "@/src/components/subscription/TrialBanner";
import { AutomationBanners } from "@/src/components/subscription/AutomationBanners";
import { ReportProblemFab } from "@/components/feedback/ReportProblemFab";
import { DemoRouteConversionCopy } from "@/components/demo/demoConversionCopy";
import { DemoSelfServiceDisclaimer } from "@/components/demo/DemoSelfServiceDisclaimer";
import { AppAuthProvider, usePermissions } from "@/hooks/useUserRole";
import { AppToastProvider } from "@/components/ui/AppToastProvider";
import { AppQueryProvider } from "@/components/providers/AppQueryProvider";
import { clearPersistedQueryClient } from "@/lib/rqPersistence";
import { useNormalizedAppPath } from "@/hooks/usePrefixedHref";
import { INTERNAL_MODE } from "@/lib/internalMode";

const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/dashboard/admin": "Dashboard",
  "/dashboard/resident": "Dashboard Residente",
  "/dashboard/compras": "Dashboard Compras",
  "/projects": "Obras",
  "/payroll": "Nóminas",
  "/workers": "Personal",
  "/quick-contract": "Contrato rápido",
  "/contract-builder": "Contrato avanzado",
  "/contracts": "Mis contratos",
  "/materials": "Materiales",
  "/suppliers": "Proveedores",
  "/config": "Configuración",
  "/config/permissions": "Permisos por rol",
  "/config/users": "Usuarios de la organización",
  "/config/invitations": "Invitaciones",
  "/config/contracts": "Plantillas de contrato",
  "/config/contracts/editor": "Editor de plantillas",
};

function getPageTitle(pathname: string): string {
  if (pathname === "/dashboard/resident") return "Dashboard Residente";
  if (pathname === "/projects") return "Obras";
  if (pathname === "/payroll") return "Nóminas";
  if (pathname === "/payroll/history") return "Historial de nóminas";
  if (pathname.startsWith("/payroll/")) return "Nómina";
  if (pathname === "/workers") return "Personal";
  if (pathname.startsWith("/workers/")) return "Perfil de trabajador";
  if (pathname.endsWith("/edit")) return "Editar ubicación";
  if (pathname.startsWith("/projects/")) return "Obra";
  if (pathname === "/config/permissions") return "Permisos por rol";
  if (pathname === "/config/users") return "Usuarios";
  if (pathname === "/config/invitations") return "Invitaciones";
  if (pathname === "/config/contracts") return "Plantillas de contrato";
  if (pathname === "/config/contracts/editor") return "Editor de plantillas";
  if (pathname === "/dashboard/admin") return "Dashboard";
  if (pathname === "/dashboard/compras") return "Dashboard Compras";
  if (pathname === "/materials") return "Materiales";
  if (pathname === "/suppliers") return "Proveedores";
  return PAGE_TITLES[pathname] ?? "Constructor de Contratos";
}

function OrgQueryCacheSync() {
  const { organizationId } = usePermissions();
  const queryClient = useQueryClient();
  const prevRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (prevRef.current === undefined) {
      prevRef.current = organizationId ?? null;
      return;
    }
    const prev = prevRef.current;
    const next = organizationId ?? null;
    if (prev !== next) {
      void clearPersistedQueryClient(queryClient);
    }
    prevRef.current = next;
  }, [organizationId, queryClient]);

  return null;
}

export function AppShellProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AppAuthProvider>
      <AppQueryProvider>
        <AppToastProvider>
          <AppShellInner>{children}</AppShellInner>
        </AppToastProvider>
      </AppQueryProvider>
    </AppAuthProvider>
  );
}

function AppShellInner({ children }: { children: React.ReactNode }) {
  const pathnameRaw = usePathname();
  const appPath = useNormalizedAppPath();
  const router = useRouter();
  const {
    user,
    sessionLoading,
    permissionsGateLoading,
    organizationId,
    organizations,
    canSeeSubscriptionBillingUi,
  } = usePermissions();
  const isDemoRoute = pathnameRaw.startsWith("/demo");
  const title = getPageTitle(appPath);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [authPermissionsSettled, setAuthPermissionsSettled] = useState(false);
  const [forceHidePermissionsGateOverlay, setForceHidePermissionsGateOverlay] =
    useState(false);

  useEffect(() => {
    if (!user) {
      setAuthPermissionsSettled(false);
      return;
    }
    if (!permissionsGateLoading) {
      setAuthPermissionsSettled(true);
    }
  }, [user, permissionsGateLoading]);

  useEffect(() => {
    if (!permissionsGateLoading) {
      setForceHidePermissionsGateOverlay(false);
      return;
    }
    const timeout = setTimeout(() => {
      setForceHidePermissionsGateOverlay(true);
      console.warn(
        "Force disabling permissions gate loading overlay (> 3s)"
      );
    }, 3000);
    return () => clearTimeout(timeout);
  }, [permissionsGateLoading]);

  const showPermissionsGateOverlay =
    !authPermissionsSettled &&
    permissionsGateLoading &&
    !forceHidePermissionsGateOverlay;

  useEffect(() => {
    if (isDemoRoute) return;
    if (sessionLoading) return;
    if (!user) {
      router.replace("/login");
    }
  }, [isDemoRoute, user, sessionLoading, router]);

  if (!isDemoRoute && sessionLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-tuvia-light">
        <p className="text-tuvia-dark/60">Cargando…</p>
      </div>
    );
  }

  if (!isDemoRoute && !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-tuvia-light">
        <p className="text-tuvia-dark/60">Redirigiendo…</p>
      </div>
    );
  }

  const activeOrg =
    organizationId != null
      ? (organizations.find((o) => o.id === organizationId) ?? null)
      : null;
  const showWelcomeSeedNotice =
    !isDemoRoute && Boolean(activeOrg?.hasDemoSeedContent);

  return (
    <div className="min-h-screen flex bg-tuvia-light relative">
      <OrgQueryCacheSync />
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <Topbar title={title} onMenuClick={() => setSidebarOpen(true)} />
        {showWelcomeSeedNotice ? <WelcomeSeedNoticeBanner /> : null}
        {!INTERNAL_MODE ? (
          <>
            <TrialBanner
              trialEndsAt={activeOrg?.trialEndsAt ?? null}
              subscriptionStatus={activeOrg?.subscriptionStatus ?? null}
              canSeeSubscriptionBillingUi={canSeeSubscriptionBillingUi}
            />
            <AutomationBanners />
            <SubscriptionReadOnlyBanner />
          </>
        ) : null}
        <main className="flex-1 overflow-auto p-4 sm:p-6">
          {!isDemoRoute ? <OnboardingChecklist /> : null}
          {isDemoRoute ? <DemoSelfServiceDisclaimer /> : null}
          {isDemoRoute ? <DemoRouteConversionCopy /> : null}
          {children}
        </main>
        {!INTERNAL_MODE ? <PlanUpgradeModalHost /> : null}
        <PlanFeatureLockedToastHost />
        {!isDemoRoute ? <ReportProblemFab /> : null}
        <OfflineSyncIndicator />
      </div>
      {showPermissionsGateOverlay && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 pointer-events-none"
          role="presentation"
        >
          <div
            className="pointer-events-auto rounded bg-white p-4 shadow"
            role="status"
            aria-live="polite"
            aria-busy="true"
          >
            Cargando…
          </div>
        </div>
      )}
    </div>
  );
}
