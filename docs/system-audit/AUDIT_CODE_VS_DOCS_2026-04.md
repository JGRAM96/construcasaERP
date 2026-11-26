# Auditoría código vs documentación (abril 2026)

Comparación entre implementación actual (`backend/`, `frontend/`) y los documentos numerados en `docs/system-audit/`.

## Resumen por prioridad

| Área | Hallazgo principal | Riesgo |
|------|-------------------|--------|
| Multi-tenant | Doc 03 afirmaba que `Attendance` no tenía `project_id`; el schema incluye `projectId`, `organizationId` y FK compuesta a `Project`. | Alto (documentación incorrecta) |
| RBAC | `requirePermission` solo aplica si `RBAC_ENFORCE=true` (salvo modo log). Docs lo mencionaban; rutas como asistencia **no** montan `requirePermission`. | Alto |
| Plan / suscripción | Doc 06 describía 402 solo para admins en escrituras; `ensureActiveSubscription` **no** distingue rol: cualquier escritura sin suscripción/trial → 402 (salvo allowlist y `/billing/*`). | Medio |
| Nómina | Doc 07 describía cadena “típica” con RBAC y plan para todas las rutas de nómina; la **asistencia** no usa `requirePermission`. Sync asistencia→nómina puede devolver `ok: false` sin reflejarse en HTTP. | Medio |

---

## 02-backend-architecture.md

| Doc decía | Código real | Riesgo |
|-----------|--------------|--------|
| Carpeta `bootstrap/` | Arranque en `system/bootstrapSystem.ts`; no existe `bootstrap/` como en el árbol antiguo. | Bajo |
| Flujo “402 solo admins en escrituras” | Obsoleto respecto a `ensureActiveSubscription.ts` actual. | Medio |
| Solo rutas listadas | También: `/admin`, `/feedback`, `/demo-request`, `POST /internal/cron/trial-emails`, `POST /internal/cron/usage-risk`. | Bajo |

---

## 03-database-schema.md

| Doc decía | Código real | Riesgo |
|-----------|--------------|--------|
| Asistencia sin `project_id` | Modelo `Attendance` con `projectId`, `organizationId`, `@@unique([workerId, projectId, date])`, FK a `Project`. | Alto |
| `Contract` sin destacar org | `organizationId` obligatorio en `Contract`; índice por org. | Medio |
| Inventario de modelos | Faltaban `AutomationEvent`, `TrialEmailLog` ligados a `Organization`. | Bajo |

---

## 05-organizations.md

| Doc decía | Código real | Riesgo |
|-----------|--------------|--------|
| Resumen incompleto de rutas | `POST /organizations` solo `authenticateUser`; `GET /me` idem; export/delete con cadenas distintas documentadas en rutas. | Bajo |

---

## 07-payroll-system.md

| Doc decía | Código real | Riesgo |
|-----------|--------------|--------|
| “Cadena típica” con RBAC para flujo de nómina | Rutas `/projects/:projectId/payroll/*` sí llevan `requirePermission`; **`/projects/:projectId/attendance`** no. | Medio |
| Referencia `13-job-queue.md` | El archivo existe y coincide con `InMemoryJobQueue`. | — |
| Sync tras guardar asistencia | `syncPayrollItemsFromAttendanceData` puede devolver `{ ok: false }`; `saveAttendance` no altera la respuesta HTTP de éxito. | Medio |

---

## 12-permissions.md

| Doc decía | Código real | Riesgo |
|-----------|--------------|--------|
| Tabla “API vs UI” | Muchas rutas GET de proyectos sin `requirePermission`; proveedores CRUD parcial; asistencia sin RBAC. | Alto |

---

## 06-billing-system.md

| Doc decía | Código real | Riesgo |
|-----------|--------------|--------|
| 402 aplicado según rol (admins vs operativos) | `ensureActiveSubscription` no usa rol; bloquea escrituras sin acceso para todos los roles. Allowlist y bypass `/billing/*`. | Medio |
| Checkout sin detalle | Controlador exige `isAccountAdminRole` para checkout/portal en handlers (además de rutas). | Bajo |

---

## Frontend (revisión puntual)

| Área | Observación |
|------|-------------|
| RBAC | La UI referencia variables como `RBAC_ENFORCE` en mensajes de admin (`frontend/src/app/(admin)/admin/page.tsx`); debe coincidir con el comportamiento real del backend documentado en `12-permissions.md`. |
| Suscripción | Hooks (`useUserRole`) importan utilidades de `@/lib/subscriptionGate` — alineación con respuestas 402 del backend recomendada tras cambios en `ensureActiveSubscription`. |

No se han encontrado documentos numerados del mismo conjunto en `frontend/`; la comparación principal fue backend ↔ `.md` listados.

---

*Esta auditoría no incluye propuestas de solución; solo hechos observados.*
