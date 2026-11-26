import type { ApiClientOptions } from "@/lib/apiClient";

/**
 * Returns API options with organizationId for project-scoped and org-scoped requests.
 * Use with apiClient: apiClient.get(path, getApiOptions(organizationId))
 */
export function getApiOptions(
  organizationId: string | null | undefined
): ApiClientOptions | undefined {
  return organizationId ? { organizationId } : undefined;
}
