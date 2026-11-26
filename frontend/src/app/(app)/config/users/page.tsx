"use client";

import { useEffect, useState, useCallback } from "react";
import { AppLink } from "@/components/ui/AppLink";
import {
  ArrowLeft,
  Plus,
  Trash2,
  Users,
  Mail,
  RefreshCw,
  Shield,
  Loader2,
  Info,
} from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { CardContainer } from "@/components/ui/CardContainer";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { FormField } from "@/components/ui/FormField";
import { usePermissions, useUserRole } from "@/hooks/useUserRole";
import { useUser } from "@/hooks/useUser";

type OrgUser = {
  id: string;
  userId: string;
  role: string;
  createdAt: string | null;
  user: { id: string; email: string; name: string | null };
};

type Invitation = {
  id: string;
  email: string;
  role: string;
  expiresAt: string;
  createdAt: string;
};

const ROLE_LABELS: Record<string, string> = {
  owner: "Propietario",
  admin: "Administrativo",
  residente: "Residente de obra",
  compras: "Compras",
  member: "Miembro",
};

const ROLE_HINTS: Record<string, string> = {
  admin: "Acceso amplio: configuración, usuarios, permisos.",
  residente: "Obra: asistencia, estimaciones, parte del personal.",
  compras: "Pedidos, proveedores, aprobaciones de compra.",
  member: "Lectura general según permisos del rol.",
};

/** Roles asignables (alineado con backend) */
const ASSIGNABLE_ROLES = ["admin", "residente", "compras", "member"] as const;

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString("es-MX", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
}

export default function OrgUsersPage() {
  const { organizationId, organizations } = useUserRole();
  const { user: authUser } = useUser();
  const { permissions: p } = usePermissions();
  const currentUserId = authUser?.id ?? null;

  const orgName =
    organizations.find((o) => o.id === organizationId)?.name ?? "Organización";

  const [users, setUsers] = useState<OrgUser[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] =
    useState<(typeof ASSIGNABLE_ROLES)[number]>("member");
  const [inviteSubmitting, setInviteSubmitting] = useState(false);

  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  const [removingUserId, setRemovingUserId] = useState<string | null>(null);
  const [invitationActionId, setInvitationActionId] = useState<string | null>(
    null
  );

  const opts = organizationId ? { organizationId } : undefined;

  const fetchUsers = useCallback(async () => {
    if (!organizationId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.get<{ users: OrgUser[]; invitations: Invitation[] }>(
        "/organization/users",
        opts
      );
      setUsers(data.users ?? []);
      setInvitations(data.invitations ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar usuarios");
      setUsers([]);
      setInvitations([]);
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const showSuccess = (msg: string) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(null), 5000);
  };

  const handleRoleChange = async (userId: string, role: string) => {
    if (!p.organization.canEdit) return;
    setUpdatingUserId(userId);
    setError(null);
    try {
      const updated = await apiClient.patch<OrgUser>(
        `/organization/users/${userId}/role`,
        { role },
        opts
      );
      setUsers((prev) =>
        prev.map((u) => (u.userId === userId ? { ...u, role: updated.role } : u))
      );
      showSuccess("Rol actualizado");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al actualizar rol");
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleRemove = async (userId: string) => {
    if (!p.organization.canEdit) return;
    if (userId === currentUserId) {
      setError("No puedes eliminarte a ti mismo.");
      return;
    }
    if (
      !confirm(
        "¿Quitar a este usuario de la organización? Perderá acceso a esta empresa."
      )
    ) {
      return;
    }
    setRemovingUserId(userId);
    setError(null);
    try {
      await apiClient.delete(`/organization/users/${userId}`, opts);
      setUsers((prev) => prev.filter((u) => u.userId !== userId));
      showSuccess("Usuario eliminado de la organización");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al eliminar usuario");
    } finally {
      setRemovingUserId(null);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = inviteEmail.trim();
    if (!email) return;
    if (!organizationId) {
      setError(
        "No hay organización activa. Selecciona una empresa o vuelve a cargar la página."
      );
      return;
    }
    setInviteSubmitting(true);
    setError(null);
    try {
      await apiClient.post(
        "/organization/invite",
        { email, role: inviteRole },
        getApiOptions(organizationId)
      );
      setInviteEmail("");
      setInviteRole("member");
      setInviteModalOpen(false);
      await fetchUsers();
      showSuccess("Invitación creada. El usuario la verá al iniciar sesión.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al enviar invitación");
    } finally {
      setInviteSubmitting(false);
    }
  };

  const handleResendInvitation = async (id: string) => {
    setInvitationActionId(id);
    setError(null);
    try {
      await apiClient.post(`/organization/invitations/${id}/resend`, {}, opts);
      await fetchUsers();
      showSuccess("Invitación renovada (nueva caducidad)");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al reenviar");
    } finally {
      setInvitationActionId(null);
    }
  };

  const handleRevokeInvitation = async (id: string) => {
    if (!confirm("¿Cancelar esta invitación?")) return;
    setInvitationActionId(id);
    setError(null);
    try {
      await apiClient.delete(`/organization/invitations/${id}`, opts);
      setInvitations((prev) => prev.filter((i) => i.id !== id));
      showSuccess("Invitación cancelada");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cancelar");
    } finally {
      setInvitationActionId(null);
    }
  };

  if (!p.organization.canEdit) {
    return (
      <div className="max-w-3xl mx-auto space-y-6 p-4 sm:p-6">
        <AppLink
          href="/config"
          className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver
        </AppLink>
        <CardContainer>
          <p className="text-tuvia-dark/70">
            No tienes permiso para gestionar el equipo. Se requiere permiso de
            organización (editar).
          </p>
        </CardContainer>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 p-4 sm:p-6">
      <AppLink
        href="/config"
        className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark"
      >
        <ArrowLeft className="w-4 h-4" />
        Configuración
      </AppLink>

      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-tuvia-primary mb-1">
            <Shield className="w-6 h-6" aria-hidden />
            <span className="text-xs font-semibold uppercase tracking-wide">
              Administración
            </span>
          </div>
          <h1 className="text-2xl font-semibold text-tuvia-dark">Equipo y accesos</h1>
          <p className="text-sm text-tuvia-dark/65 mt-1 max-w-xl">
            <strong>{orgName}</strong> — invita por correo, asigna rol y mantén al día
            quién tiene acceso.
          </p>
        </div>
        <PrimaryButton
          onClick={() => {
            setInviteModalOpen(true);
            setError(null);
          }}
          className="shrink-0"
          disabled={!organizationId}
          title={
            !organizationId
              ? "Espera a que cargue la organización"
              : undefined
          }
        >
          <Plus className="w-4 h-4" />
          Invitar por email
        </PrimaryButton>
      </div>

      {success && (
        <div className="p-4 rounded-lg bg-green-50 border border-green-200 text-green-800 text-sm">
          {success}
        </div>
      )}
      {error && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      <CardContainer className="overflow-hidden">
        <div className="flex items-center gap-2 mb-4">
          <Users className="w-5 h-5 text-tuvia-primary" aria-hidden />
          <h2 className="text-lg font-semibold text-tuvia-dark">Miembros</h2>
        </div>
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-tuvia-dark/60">
            <Loader2 className="w-5 h-5 animate-spin" />
            Cargando equipo…
          </div>
        ) : users.length === 0 ? (
          <p className="text-tuvia-dark/60 text-sm py-8 text-center">
            No hay miembros listados.
          </p>
        ) : (
          <div className="overflow-x-auto -mx-4 sm:mx-0">
            <table className="w-full text-sm min-w-[640px]">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-tuvia-dark/55">
                  <th className="pb-3 pl-4 sm:pl-0 pr-3 font-medium">Usuario</th>
                  <th className="pb-3 pr-3 font-medium w-[200px]">Rol</th>
                  <th className="pb-3 pr-3 font-medium w-[140px]">Alta</th>
                  <th className="pb-3 pr-4 sm:pr-0 text-right w-[100px] font-medium">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isOwner = u.role === "owner";
                  const isSelf = Boolean(
                    currentUserId && u.userId === currentUserId
                  );
                  return (
                    <tr
                      key={u.id}
                      className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60"
                    >
                      <td className="py-3 pl-4 sm:pl-0 pr-3">
                        <p className="font-medium text-tuvia-dark truncate">
                          {u.user.name || u.user.email}
                          {isSelf && (
                            <span className="ml-2 text-xs font-normal text-tuvia-primary">
                              (tú)
                            </span>
                          )}
                        </p>
                        <p className="text-tuvia-dark/55 text-xs truncate">
                          {u.user.email}
                        </p>
                      </td>
                      <td className="py-3 pr-3 align-top">
                        {isOwner ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-tuvia-dark">
                            {ROLE_LABELS.owner}
                          </span>
                        ) : (
                          <select
                            value={u.role}
                            onChange={(e) =>
                              handleRoleChange(u.userId, e.target.value)
                            }
                            disabled={updatingUserId === u.userId}
                            className="w-full max-w-[190px] rounded-lg border border-slate-200 px-2 py-1.5 text-sm bg-white"
                          >
                            {ASSIGNABLE_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {ROLE_LABELS[r] ?? r}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-tuvia-dark/65 text-xs whitespace-nowrap">
                        {formatDate(u.createdAt ?? undefined)}
                      </td>
                      <td className="py-3 pr-4 sm:pr-0 text-right">
                        {isOwner ? (
                          <span className="text-xs text-tuvia-dark/40">—</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleRemove(u.userId)}
                            disabled={
                              removingUserId === u.userId ||
                              isSelf
                            }
                            title={
                              isSelf
                                ? "No puedes quitarte a ti mismo aquí"
                                : "Quitar de la organización"
                            }
                            className="inline-flex items-center justify-center p-2 rounded-lg text-red-600 hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed"
                            aria-label="Quitar usuario"
                          >
                            {removingUserId === u.userId ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContainer>

      <CardContainer>
        <div className="flex items-center gap-2 mb-2">
          <Mail className="w-5 h-5 text-tuvia-primary" aria-hidden />
          <h2 className="text-lg font-semibold text-tuvia-dark">
            Invitaciones pendientes
          </h2>
        </div>
        <p className="text-sm text-tuvia-dark/60 mb-4">
          El invitado verá la invitación al iniciar sesión con ese correo (página{" "}
          <AppLink href="/config/invitations" className="text-tuvia-primary hover:underline">
            Invitaciones
          </AppLink>
          ).
        </p>
        {loading ? null : invitations.length === 0 ? (
          <p className="text-sm text-tuvia-dark/50 py-4">
            No hay invitaciones activas.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[560px]">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-tuvia-dark/55">
                  <th className="pb-3 font-medium">Email</th>
                  <th className="pb-3 font-medium w-[160px]">Rol</th>
                  <th className="pb-3 font-medium w-[160px]">Caduca</th>
                  <th className="pb-3 text-right font-medium w-[180px]">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {invitations.map((inv) => (
                  <tr
                    key={inv.id}
                    className="border-b border-slate-100 last:border-0"
                  >
                    <td className="py-3 text-tuvia-dark">{inv.email}</td>
                    <td className="py-3">
                      {ROLE_LABELS[inv.role] ?? inv.role}
                    </td>
                    <td className="py-3 text-tuvia-dark/70 text-xs whitespace-nowrap">
                      {formatDate(inv.expiresAt)}
                    </td>
                    <td className="py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => void handleResendInvitation(inv.id)}
                        disabled={invitationActionId === inv.id}
                        className="inline-flex items-center gap-1 text-xs font-medium text-tuvia-primary hover:underline disabled:opacity-50"
                      >
                        {invitationActionId === inv.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                        Renovar plazo
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRevokeInvitation(inv.id)}
                        disabled={invitationActionId === inv.id}
                        className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline disabled:opacity-50"
                      >
                        Cancelar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContainer>

      <CardContainer className="bg-slate-50/80 border-slate-200/80">
        <div className="flex gap-2">
          <Info className="w-5 h-5 text-tuvia-dark/50 shrink-0 mt-0.5" />
          <div className="text-sm text-tuvia-dark/75 space-y-2">
            <p className="font-medium text-tuvia-dark">Roles</p>
            <ul className="list-disc list-inside space-y-1">
              {ASSIGNABLE_ROLES.map((r) => (
                <li key={r}>
                  <strong>{ROLE_LABELS[r]}</strong>: {ROLE_HINTS[r]}
                </li>
              ))}
            </ul>
            <p className="text-xs text-tuvia-dark/55 pt-1">
              Los permisos detallados por módulo se configuran en{" "}
              <AppLink
                href="/config/permissions"
                className="text-tuvia-primary font-medium hover:underline"
              >
                Permisos por rol
              </AppLink>
              .
            </p>
          </div>
        </div>
      </CardContainer>

      {inviteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="invite-title"
        >
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden border border-slate-200">
            <div className="p-6 border-b border-slate-100">
              <h2 id="invite-title" className="text-lg font-semibold text-tuvia-dark">
                Invitar a {orgName}
              </h2>
              <p className="text-sm text-tuvia-dark/60 mt-1">
                Se enviará una invitación vinculada a este correo (el usuario debe
                tener cuenta o crearla con el mismo email).
              </p>
            </div>
            <form onSubmit={handleInvite} className="p-6 space-y-4">
              <FormField label="Correo electrónico" required>
                <input
                  type="email"
                  autoComplete="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="nombre@empresa.com"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-tuvia-primary/30"
                />
              </FormField>
              <FormField label="Rol inicial">
                <select
                  value={inviteRole}
                  onChange={(e) =>
                    setInviteRole(
                      e.target.value as (typeof ASSIGNABLE_ROLES)[number]
                    )
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-tuvia-primary/30"
                >
                  {ASSIGNABLE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r] ?? r}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-tuvia-dark/55 mt-1.5">
                  {ROLE_HINTS[inviteRole]}
                </p>
              </FormField>
              <div className="flex flex-wrap gap-3 pt-2">
                <PrimaryButton
                  type="submit"
                  disabled={inviteSubmitting || !organizationId}
                >
                  {inviteSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Enviando…
                    </>
                  ) : (
                    "Crear invitación"
                  )}
                </PrimaryButton>
                <button
                  type="button"
                  onClick={() => setInviteModalOpen(false)}
                  className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-medium text-tuvia-dark hover:bg-slate-50"
                >
                  Cerrar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
