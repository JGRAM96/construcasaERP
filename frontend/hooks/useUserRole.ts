"use client";

/**
 * Membresía por organización (`role`) y permisos RBAC.
 * El plan comercial (BASIC/PRO/ENTERPRISE) viene de GET /user/plan vía `useOrganizationPlan`, no de aquí.
 *
 * Carga de datos: un único `useAppAuthData()` vive en `AppAuthProvider` (layout (app));
 * `useUserRole` y `usePermissions` leen ese estado vía contexto (sin volver a llamar a la API).
 */

import {
  useEffect,
  useState,
  useCallback,
  createContext,
  useContext,
  createElement,
  type ReactNode,
} from "react";
import { apiClient } from "@/lib/apiClient";
import { PAYROLL_ENABLED } from "@/lib/internalMode";
import { useUser } from "@/hooks/useUser";
import {
  subscriptionAllowsWrites as computeSubscriptionAllowsWrites,
} from "@/lib/subscriptionGate";
import { isAccountAdminRole } from "@/lib/accountRole";
export { isAccountAdminRole, isOperationalRole } from "@/lib/accountRole";

export type Role = "admin" | "owner" | "residente" | "compras" | null;

/** Recursos alineados con el backend (`permissions.service` / RolePermission). */
export const APP_RESOURCES = [
  "workers",
  "payroll",
  "attendance",
  "orders",
  "projects",
  "subcontracts",
  "estimations",
  "reports",
  "contracts",
  "materials",
  "organization",
  "financial",
  "worker_documents",
] as const;

export type AppResource = (typeof APP_RESOURCES)[number];

export type AtomicPermissionFlags = {
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
};

function emptyFlags(): AtomicPermissionFlags {
  return {
    canView: false,
    canCreate: false,
    canEdit: false,
    canDelete: false,
    canApprove: false,
  };
}

function normalizeRole(backendRole: string | undefined): Role {
  if (!backendRole) return null;
  const r = backendRole.toLowerCase();
  if (r === "owner") return "owner";
  if (r === "admin") return "admin";
  if (r === "residente") return "residente";
  if (r === "compras") return "compras";
  return null;
}

export type OrgMembership = {
  id: string;
  name: string;
  role: string;
  subscriptionStatus: string | null;
  trialEndsAt: string | null;
  /** Organización con proyecto(es) de bienvenida sembrado(s) en el alta */
  hasDemoSeedContent?: boolean;
};

type PermissionRecord = {
  resource: string;
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
};

/** Matriz por recurso; solo flags atómicos desde la API. */
export function buildPermissionsMatrix(
  records: PermissionRecord[]
): Record<AppResource, AtomicPermissionFlags> {
  const base = Object.fromEntries(
    APP_RESOURCES.map((r) => [r, emptyFlags()])
  ) as Record<AppResource, AtomicPermissionFlags>;

  for (const row of records) {
    const res = row.resource as string;
    if (!(APP_RESOURCES as readonly string[]).includes(res)) continue;
    const r = res as AppResource;
    base[r] = {
      canView: row.canView,
      canCreate: row.canCreate,
      canEdit: row.canEdit,
      canDelete: row.canDelete,
      canApprove: row.canApprove,
    };
  }
  return base;
}

/**
 * Única fuente de verdad: sesión + GET /organizations/me + GET /permissions/me.
 * Debe usarse solo dentro de `AppAuthProvider` (una vez en el layout).
 */
function useAppAuthData() {
  const { user: sessionUser, loading: sessionLoading, accessStatus } = useUser();
  const [role, setRole] = useState<Role>(null);
  const [organizationId, setOrganizationId] = useState<string | null>(null);
  const [organizations, setOrganizations] = useState<OrgMembership[]>([]);
  const [roleLoading, setRoleLoading] = useState(true);
  const [userRoleError, setUserRoleError] = useState<string | null>(null);
  const [apiPerms, setApiPerms] = useState<PermissionRecord[]>([]);
  const [permissionsReady, setPermissionsReady] = useState(false);

  const refetchUserRole = useCallback(async () => {
    setRoleLoading(true);
    setUserRoleError(null);
    try {
      const data = await apiClient.get<{
        organizations: Array<{
          id: string;
          name: string;
          role: string;
          subscriptionStatus?: string | null;
          trialEndsAt?: string | null;
          hasDemoSeedContent?: boolean;
        }>;
      }>("/organizations/me");
      const raw = data.organizations ?? [];
      const orgs: OrgMembership[] = raw.map((o) => ({
        id: o.id,
        name: o.name,
        role: o.role,
        subscriptionStatus:
          o.subscriptionStatus === null || typeof o.subscriptionStatus === "string"
            ? o.subscriptionStatus
            : null,
        trialEndsAt:
          o.trialEndsAt === null || typeof o.trialEndsAt === "string"
            ? o.trialEndsAt
            : o.trialEndsAt != null
              ? String(o.trialEndsAt)
              : null,
        hasDemoSeedContent: Boolean(o.hasDemoSeedContent),
      }));
      setOrganizations(orgs);

      if (orgs.length === 0) {
        setRole(null);
        setOrganizationId(null);
        return;
      }

      const target = orgs[0];
      setOrganizationId(target?.id ?? null);
      setRole(normalizeRole(target?.role));
    } catch {
      setRole(null);
      setUserRoleError("Error al cargar rol");
    } finally {
      setRoleLoading(false);
    }
  }, []);

  useEffect(() => {
    if (sessionLoading) return;

    if (!sessionUser) {
      setRole(null);
      setOrganizationId(null);
      setOrganizations([]);
      setRoleLoading(false);
      setUserRoleError(null);
      return;
    }

    void refetchUserRole();
  }, [sessionLoading, sessionUser, refetchUserRole]);

  useEffect(() => {
    if (sessionLoading || roleLoading) return;

    if (!sessionUser) {
      setApiPerms([]);
      setPermissionsReady(true);
      return;
    }

    if (!organizationId) {
      setPermissionsReady(true);
      return;
    }

    let cancelled = false;
    setPermissionsReady(false);

    const opts = { organizationId };
    apiClient
      .get<{ permissions: PermissionRecord[] }>("/permissions/me", opts)
      .then((data) => {
        if (cancelled) return;
        const permissions = data.permissions ?? [];
        if (permissions.length > 0) {
          setApiPerms(permissions);
        }
        setPermissionsReady(true);
      })
      .catch(() => {
        if (cancelled) return;
        setPermissionsReady(true);
      });

    return () => {
      cancelled = true;
    };
  }, [sessionLoading, roleLoading, sessionUser, organizationId]);

  /** Con el módulo apagado nadie "tiene" nómina: así ninguna pantalla la muestra ni la consulta. */
  const permissions = buildPermissionsMatrix(
    PAYROLL_ENABLED ? apiPerms : apiPerms.filter((r) => r.resource !== "payroll")
  );

  const roleOrgLoading = sessionLoading || roleLoading;
  const waitingForPermissions = Boolean(
    sessionUser && organizationId && !permissionsReady
  );
  const permissionsLoading = roleOrgLoading || waitingForPermissions;
  const permissionsGateLoading = roleLoading || waitingForPermissions;

  const activeMembership =
    organizationId != null
      ? organizations.find((o) => o.id === organizationId) ?? null
      : null;

  const subscriptionAllowsWrites = computeSubscriptionAllowsWrites(activeMembership);
  const isOwner = isAccountAdminRole(activeMembership?.role);
  const canSeeSubscriptionBillingUi = isOwner;

  return {
    role,
    organizationId,
    organizations,
    user: sessionUser,
    accessStatus,
    sessionLoading,
    roleLoading,
    userRoleError,
    refetchUserRole,
    permissionsReady,
    permissions,
    permissionsLoading,
    permissionsGateLoading,
    subscriptionAllowsWrites,
    isOwner,
    canSeeSubscriptionBillingUi,
  };
}

type AppAuthContextValue = ReturnType<typeof useAppAuthData>;

const AppAuthContext = createContext<AppAuthContextValue | null>(null);

/**
 * Proporciona sesión, organización y permisos a todo el subárbol (app).
 * Debe usarse una sola vez en el layout (app), no en cada página.
 */
export function AppAuthProvider({ children }: { children: ReactNode }) {
  const value = useAppAuthData();
  return createElement(
    AppAuthContext.Provider,
    { value },
    children
  );
}

function warnOrgMismatch(organizationId: string | null | undefined, active: string | null) {
  if (
    process.env.NODE_ENV === "development" &&
    organizationId != null &&
    organizationId !== active
  ) {
    console.warn(
      "[AppAuth] useUserRole / usePermissions(organizationId): la org solicitada no coincide con la org activa; se usa el estado de sesión (una sola org en layout)."
    );
  }
}

export function useUserRole(organizationId?: string | null) {
  const ctx = useContext(AppAuthContext);
  if (ctx == null) {
    throw new Error("useUserRole debe usarse dentro de <AppAuthProvider> (app layout).");
  }
  warnOrgMismatch(organizationId, ctx.organizationId);
  return {
    role: ctx.role,
    organizationId: ctx.organizationId,
    organizations: ctx.organizations,
    loading: ctx.sessionLoading || ctx.roleLoading,
    sessionLoading: ctx.sessionLoading,
    roleLoading: ctx.roleLoading,
    user: ctx.user,
    error: ctx.userRoleError,
    refetch: ctx.refetchUserRole,
  };
}

/** Permisos de UI: matriz atómica por recurso (sin flags compuestos). */
export function usePermissions(organizationId?: string | null) {
  const ctx = useContext(AppAuthContext);
  if (ctx == null) {
    throw new Error("usePermissions debe usarse dentro de <AppAuthProvider> (app layout).");
  }
  warnOrgMismatch(organizationId, ctx.organizationId);
  return {
    user: ctx.user,
    accessStatus: ctx.accessStatus,
    sessionLoading: ctx.sessionLoading,
    loading: ctx.permissionsLoading,
    permissionsGateLoading: ctx.permissionsGateLoading,
    organizationId: ctx.organizationId,
    permissionsReady: ctx.permissionsReady,
    permissions: ctx.permissions,
    organizations: ctx.organizations,
    subscriptionAllowsWrites: ctx.subscriptionAllowsWrites,
    isOwner: ctx.isOwner,
    canSeeSubscriptionBillingUi: ctx.canSeeSubscriptionBillingUi,
  };
}
