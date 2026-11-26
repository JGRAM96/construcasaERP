"use client";

/**
 * Permisos de UI: matriz atómica por recurso (`permissions.*.{canView|canCreate|...}`).
 * Ver `./useUserRole` (`buildPermissionsMatrix`, `APP_RESOURCES`).
 */
export {
  usePermissions,
  useUserRole,
  buildPermissionsMatrix,
  APP_RESOURCES,
  type Role,
  type AppResource,
  type AtomicPermissionFlags,
} from "./useUserRole";
