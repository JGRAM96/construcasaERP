"use client";

/**
 * Claves y hooks compartidos para caché de listados (React Query).
 * Misma clave = mismos datos al navegar entre pantallas.
 */

import {
  useQuery,
  keepPreviousData,
  type UseQueryResult,
} from "@tanstack/react-query";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";

export const queryKeys = {
  projects: (orgId: string | null | undefined) =>
    ["api", "projects", "list", orgId ?? ""] as const,
  contracts: (orgId: string | null | undefined) =>
    ["api", "contracts", "list", orgId ?? ""] as const,
  workers: (orgId: string | null | undefined) =>
    ["api", "workers", "list", orgId ?? ""] as const,
  workerProfile: (orgId: string | null | undefined, workerId: string) =>
    ["api", "workers", "profile", orgId ?? "", workerId] as const,
};

type ProjectsListRes = { projects: unknown[] };
type ContractsListRes = { contracts: unknown[] };
type WorkersListRes = { workers: unknown[] };

function projectsQueryFn(organizationId: string | null | undefined) {
  return () =>
    apiClient.get<ProjectsListRes>("/projects", getApiOptions(organizationId));
}

function contractsQueryFn(organizationId: string | null | undefined) {
  return () =>
    apiClient.get<ContractsListRes>("/contracts", getApiOptions(organizationId));
}

function workersQueryFn(organizationId: string | null | undefined) {
  return () =>
    apiClient.get<WorkersListRes>("/workers", getApiOptions(organizationId));
}

export function useProjectsListQuery(organizationId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.projects(organizationId),
    queryFn: projectsQueryFn(organizationId),
    enabled: organizationId != null && organizationId !== "",
    placeholderData: keepPreviousData,
  });
}

export function useContractsListQuery(organizationId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.contracts(organizationId),
    queryFn: contractsQueryFn(organizationId),
    enabled: organizationId != null && organizationId !== "",
    placeholderData: keepPreviousData,
  });
}

export function useWorkersListQuery(organizationId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.workers(organizationId),
    queryFn: workersQueryFn(organizationId),
    enabled: organizationId != null && organizationId !== "",
    placeholderData: keepPreviousData,
  });
}

export type WorkerProfileBundle<TProfile = unknown, TContract = unknown> = {
  profile: TProfile;
  workerContracts: TContract[];
};

export function useWorkerProfileQuery<TProfile, TContract>(
  organizationId: string | null | undefined,
  workerId: string | null | undefined,
  options?: { enabled?: boolean; includeContracts?: boolean }
): UseQueryResult<WorkerProfileBundle<TProfile, TContract>, Error> {
  const includeContracts = options?.includeContracts !== false;
  const hasId = Boolean(workerId);
  return useQuery({
    queryKey: queryKeys.workerProfile(organizationId, workerId ?? ""),
    queryFn: async () => {
      const o = getApiOptions(organizationId);
      const [profile, history] = await Promise.all([
        apiClient.get<TProfile>(`/workers/${workerId}`, o),
        includeContracts
          ? apiClient.get<{ workerContracts: TContract[] }>(
              `/workers/${workerId}/contracts`,
              o
            )
          : Promise.resolve({ workerContracts: [] as TContract[] }),
      ]);
      return {
        profile,
        workerContracts: history.workerContracts ?? [],
      };
    },
    enabled:
      (options?.enabled !== false) &&
      organizationId != null &&
      organizationId !== "" &&
      hasId,
  });
}
