"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { useAppRouter } from "@/hooks/useAppRouter";
import { AppLink } from "@/components/ui/AppLink";
import { MapPin, ArrowLeft } from "lucide-react";
import { CardContainer } from "@/components/ui/CardContainer";
import { apiClient } from "@/lib/apiClient";
import type { LocationCoords } from "@/components/maps/LocationPicker";
import { AddressAutocomplete } from "@/components/AddressAutocomplete";
import { usePermissions, useUserRole } from "@/hooks/useUserRole";

const LocationPicker = dynamic(
  () => import("@/components/maps/LocationPicker").then((m) => m.LocationPicker),
  { ssr: false, loading: () => <div className="h-[280px] rounded-xl bg-slate-100 animate-pulse flex items-center justify-center text-tuvia-dark/50">Cargando mapa…</div> }
);

type Project = {
  id: string;
  name: string;
  clientName: string;
  location: string | null;
  latitude: number | null;
  longitude: number | null;
  budgetAmount?: number | string;
  startDate: string | null;
  endDate: string | null;
  status: string;
  contractExtensionAmount?: number | string | null;
  contractExtensionDays: number | null;
  residentUser?: { id: string; name: string | null; email: string } | null;
};

type OrgUser = {
  id: string;
  userId: string;
  role: string;
  user: { id: string; email: string; name: string | null };
};

export default function ProjectEditPage() {
  const params = useParams();
  const router = useAppRouter();
  const id = params.id as string;
  const { organizationId } = useUserRole();
  const { permissions: perm } = usePermissions();
  const canViewAmounts = perm.financial.canView;

  const [project, setProject] = useState<Project | null>(null);
  const [orgUsers, setOrgUsers] = useState<OrgUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [clientName, setClientName] = useState("");
  const [budgetAmount, setBudgetAmount] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [address, setAddress] = useState("");
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [residentUserId, setResidentUserId] = useState<string>("");
  const [showMap, setShowMap] = useState(true);
  const [contractExtensionAmount, setContractExtensionAmount] = useState("");
  const [contractExtensionDays, setContractExtensionDays] = useState("");

  const opts = organizationId ? { organizationId } : undefined;

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setError(null);
    apiClient
      .get<Project>(`/projects/${id}`, opts)
      .then((p) => {
        setProject(p);
        setName(p.name ?? "");
        setClientName(p.clientName ?? "");
        setBudgetAmount(p.budgetAmount != null ? String(p.budgetAmount) : "");
        setStartDate(p.startDate ? p.startDate.slice(0, 10) : "");
        setEndDate(p.endDate ? p.endDate.slice(0, 10) : "");
        setAddress(p.location ?? "");
        setLatitude(p.latitude ?? null);
        setLongitude(p.longitude ?? null);
        setResidentUserId(p.residentUser?.id ?? "");
        setContractExtensionAmount(
          p.contractExtensionAmount != null ? String(p.contractExtensionAmount) : ""
        );
        setContractExtensionDays(
          p.contractExtensionDays != null ? String(p.contractExtensionDays) : ""
        );
      })
      .catch((e) => {
        const err = e as Error & { status?: number };
        if (err.status === 404) router.replace("/projects");
        setError(err instanceof Error ? err.message : "Error al cargar");
      })
      .finally(() => setLoading(false));
  }, [id, router, organizationId]);

  useEffect(() => {
    if (!organizationId) return;
    apiClient
      .get<{ users: OrgUser[] }>("/organization/users", opts)
      .then((d) => setOrgUsers(d.users ?? []))
      .catch(() => setOrgUsers([]));
  }, [organizationId]);

  const handleLocationChange = (coords: LocationCoords) => {
    setLatitude(coords.latitude);
    setLongitude(coords.longitude);
  };

  const handleAddressSelect = (place: { formatted_address: string; latitude: number | null; longitude: number | null }) => {
    setAddress(place.formatted_address);
    if (place.latitude != null && place.longitude != null) {
      setLatitude(place.latitude);
      setLongitude(place.longitude);
    }
    setShowMap(true);
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      alert("Tu navegador no soporta geolocalización");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude);
        setLongitude(position.coords.longitude);
        setShowMap(true);
      },
      (err) => {
        console.error("Geolocation error:", err);
        alert("No se pudo obtener tu ubicación. Verifica los permisos del navegador.");
      },
      { enableHighAccuracy: true }
    );
  };

  const handleSave = async () => {
    if (!id) return;
    setSaving(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        name: name.trim(),
        clientName: clientName.trim(),
        startDate: startDate.trim() || null,
        endDate: endDate.trim() || null,
        location: address.trim() || null,
        latitude,
        longitude,
        residentUserId: residentUserId || null,
      };
      // Sin este permiso la API no envía los montos: guardarlos aquí los borraría.
      if (canViewAmounts) {
        payload.budgetAmount = budgetAmount ? parseFloat(budgetAmount) : 0;
        payload.contractExtensionAmount = parseFloat(contractExtensionAmount) || null;
      }
      if (contractExtensionDays.trim() !== "") {
        payload.contractExtensionDays = parseInt(contractExtensionDays, 10) || null;
      } else {
        payload.contractExtensionDays = null;
      }
      await apiClient.patch(`/projects/${id}`, payload, opts);
      router.push(`/projects/${id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto">
        <p className="text-tuvia-dark/60">Cargando…</p>
      </div>
    );
  }

  if (error && !project) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-red-700">{error}</div>
        <AppLink href={`/projects/${id}`} className="mt-4 inline-block text-sm text-tuvia-primary hover:underline">
          ← Volver al proyecto
        </AppLink>
      </div>
    );
  }

  if (!project) return null;

  const hasCoords = latitude != null && longitude != null;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <AppLink
        href={`/projects/${id}`}
        className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-primary"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver al proyecto
      </AppLink>

      <div>
        <h1 className="text-xl font-semibold text-tuvia-dark">Editar proyecto</h1>
        <p className="text-sm text-tuvia-dark/60 mt-0.5">
          {project.name} — Datos generales, ubicación y ampliación.
        </p>
      </div>

      <CardContainer className="p-5 sm:p-6">
        <h2 className="text-base font-semibold text-tuvia-dark mb-4">Datos generales</h2>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-tuvia-dark mb-1.5">Nombre de la obra</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-4 py-3"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-tuvia-dark mb-1.5">Cliente</label>
            <input
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-4 py-3"
              required
            />
          </div>
          {canViewAmounts && (
          <div>
            <label className="block text-sm font-medium text-tuvia-dark mb-1.5">Presupuesto (MXN)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={budgetAmount}
              onChange={(e) => setBudgetAmount(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-4 py-3"
            />
          </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-tuvia-dark mb-1.5">Fecha inicio</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-4 py-3"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-tuvia-dark mb-1.5">Fecha fin</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-4 py-3"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-tuvia-dark mb-1.5">Residente responsable</label>
            <select
              value={residentUserId}
              onChange={(e) => setResidentUserId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-4 py-3"
            >
              <option value="">Sin asignar</option>
              {orgUsers.map((ou) => (
                <option key={ou.user.id} value={ou.user.id}>
                  {ou.user.name || ou.user.email}
                </option>
              ))}
            </select>
          </div>
        </div>
      </CardContainer>

      <CardContainer className="p-5 sm:p-6">
        <h2 className="text-base font-semibold text-tuvia-dark mb-4">
          Ampliación de contrato
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {canViewAmounts && (
          <div>
            <label className="block text-sm font-medium text-tuvia-dark mb-1.5">Monto ampliación (MXN)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={contractExtensionAmount}
              onChange={(e) => setContractExtensionAmount(e.target.value)}
              placeholder="Opcional"
              className="w-full rounded-xl border border-slate-200 px-4 py-3"
            />
          </div>
          )}
          <div>
            <label className="block text-sm font-medium text-tuvia-dark mb-1.5">Días ampliación</label>
            <input
              type="number"
              min="0"
              value={contractExtensionDays}
              onChange={(e) => setContractExtensionDays(e.target.value)}
              placeholder="Opcional"
              className="w-full rounded-xl border border-slate-200 px-4 py-3"
            />
          </div>
        </div>
      </CardContainer>

      <CardContainer className="p-5 sm:p-6">
        <h2 className="text-base font-semibold text-tuvia-dark mb-4 flex items-center gap-2">
          <MapPin className="w-4 h-4" />
          Ubicación
        </h2>
        <div className="mb-4">
          <label className="block text-sm font-medium text-tuvia-dark mb-1.5">Dirección</label>
          <AddressAutocomplete
            value={address}
            onChange={handleAddressSelect}
            placeholder="Escribe para buscar dirección…"
          />
        </div>
        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          <button
            type="button"
            onClick={handleUseMyLocation}
            className="flex-1 px-4 py-3 rounded-xl border-2 border-slate-200 bg-white text-sm font-medium text-tuvia-dark hover:border-tuvia-primary/50 hover:bg-tuvia-primary/5 transition-colors"
          >
            Usar mi ubicación
          </button>
          <button
            type="button"
            onClick={() => setShowMap((v) => !v)}
            className="flex-1 px-4 py-3 rounded-xl border-2 border-slate-200 bg-white text-sm font-medium text-tuvia-dark hover:border-tuvia-primary/50 hover:bg-tuvia-primary/5 transition-colors"
          >
            {showMap ? "Ocultar mapa" : "Seleccionar en mapa"}
          </button>
        </div>
        {showMap && (
          <LocationPicker
            latitude={latitude}
            longitude={longitude}
            onLocationChange={handleLocationChange}
            height="320px"
          />
        )}
        {hasCoords && !showMap && (
          <p className="text-sm text-tuvia-dark/70 mt-2">
            Coordenadas: {latitude!.toFixed(5)}, {longitude!.toFixed(5)}
          </p>
        )}
      </CardContainer>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-red-700 text-sm">
          {error}
        </div>
      )}

      <div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || !name.trim() || !clientName.trim()}
          className="px-6 py-2.5 rounded-xl bg-tuvia-primary text-white font-medium hover:bg-tuvia-primary/90 disabled:opacity-50"
        >
          {saving ? "Guardando…" : "Guardar"}
        </button>
      </div>
    </div>
  );
}
