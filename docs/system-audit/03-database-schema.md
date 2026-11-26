# 03 — Base de datos (Prisma)

**Archivo:** `backend/prisma/schema.prisma`  
**Motor:** PostgreSQL (`DATABASE_URL`, `directUrl` = `DIRECT_URL`).  
**Última revisión contra código:** abril 2026

## Registro de discrepancias (auditoría)

| Qué decía la versión anterior | Qué muestra el schema / código | Riesgo |
|------------------------------|--------------------------------|--------|
| `Attendance` sin vínculo a proyecto en BD | Modelo `Attendance` incluye **`projectId`**, **`organizationId`**, FK compuesta `(projectId, organizationId)` → `Project`, y `@@unique([workerId, projectId, date])`. | Alto |
| `Contract` como ligado solo a usuario | `Contract` tiene **`organizationId` obligatorio** y relación con `Organization`; opcionalmente `projectId`, `workerId`. | Medio |
| Inventario cerrado | Existían modelos no listados: p. ej. **`AutomationEvent`**, **`TrialEmailLog`** asociados a `Organization`. | Bajo |

---

## Modelos (inventario principal)

| Modelo | Tabla (`@@map`) | Rol |
|--------|-----------------|-----|
| `User` | (default) | Usuario app; `email` unique; `isPlatformAdmin` |
| `UserPlan` | `user_plans` | **DEPRECATED** — no usar en lógica nueva |
| `Contract` | `contracts` | `contract_id` **unique**; **`organizationId`** obligatorio; `projectId`, `workerId` opcionales; `legacy_unscoped` |
| `Clause`, `ClauseVariable`, `ContractArchetype`, … | varias | Motor legal / plantillas sistema |
| `ContractTemplate`, `ContractTemplateLaboral` | | Plantillas por tipo |
| `ContractTemplateCustom` | `contract_templates_custom` | Plantillas HTML por org; `variables` JSON; `type` contract/receipt |
| `ContractTemplateVersion` | | Historial HTML |
| `WorkerContract` | `worker_contracts` | Contrato laboral por trabajador/proyecto/plantilla |
| `QuickContract*` | | Secciones/cláusulas/variables contrato rápido |
| `Organization` | `organizations` | Tenant; `planType`; Stripe; `subscriptionStatus`; campos trial marcados deprecated en comentarios |
| `AutomationEvent` | `automation_events` | Eventos de automatización por org |
| `TrialEmailLog` | `trial_email_logs` | Dedup secuencia correos trial |
| `StripeWebhookEvent` | `stripe_webhook_events` | Idempotencia webhooks |
| `OrganizationUser` | `organization_users` | Membresía; `role` string |
| `OrganizationInvitation` | `organization_invitations` | Invitaciones email/token |
| `MaterialCatalog` | `material_catalog` | Catálogo global materiales |
| `Project` | `projects` | Obra; FK `organizationId`; `residentUserId` opcional; `@@unique([id, organizationId])` |
| `Estimation`, `Subcontract`, `SubcontractPayment` | | Finanzas obra |
| `MaterialOrder`, `MaterialOrderItem`, `MaterialPurchase`, `order_invoices` | | Pedidos, compras, facturas |
| `FinancialMovement` | `financial_movements` | Movimientos con `type` enum; FK compuesta proyecto+org |
| `Worker`, `WorkerAuditLog`, `WorkerDocument` | | Trabajadores, auditoría datos legales, documentos |
| `WorkerProject` | `worker_projects` | Asignación trabajador–obra |
| `Attendance` | `attendances` | **Trabajador + fecha + proyecto + org**; FK compuesta a `Project` |
| `Payroll`, `PayrollItem`, `PayrollReceipt`, `PayrollProcessingMetric` | | Nómina, líneas, recibos PDF, métricas |
| `Supplier`, `SupplierPayment` | | Proveedores y pagos |
| `RolePermission` | `role_permissions` | RBAC: `role` + `resource` + `canView`… (mapeo snake en BD: `can_view`, …) |
| `UserFeedback` | `user_feedback` | Feedback in-app |
| `DemoRequest` | `demo_requests` | Leads demo |
| `project_schedules` | | Cronogramas |

## Relaciones críticas

- **Organization** 1—N **Project**, **Worker**, **Contract**, **ContractTemplateCustom**, **Supplier**, **AutomationEvent**, **TrialEmailLog**, etc.
- **OrganizationUser** N—1 **User** y **Organization**; `@@unique([organizationId, userId])`.
- **Project** — **Payroll**, **MaterialOrder**, **FinancialMovement** (vía clave compuesta con org), **WorkerProject**, **Attendance**, etc.
- **Payroll** — **PayrollItem** — **Worker**; **PayrollReceipt** enlaza payroll + item + worker.

## Flujo lógico asistencia ↔ nómina

- **`Attendance`:** columnas explícitas **`projectId`**, **`organizationId`**, `workerId`, `date`, `present`. Restricción única `(workerId, projectId, date)`. La FK compuesta asegura coherencia **proyecto–organización**.
- **`Payroll`:** ancla a **proyecto** y semana (`week_start` / `week_end`); `@@unique([projectId, weekStart])`.
- **Sincronización en aplicación:** al guardar asistencia, el servicio busca un `Payroll` en **borrador** para esa obra/semana y actualiza ítems existentes (`attendancePayrollSync.service.ts`). No hay FK desde `attendances` hacia `payrolls`; la trazabilidad es por proyecto/semana y reglas de servicio.

**Nota:** En Prisma, `PayrollItem` **no** declara `@@unique([payrollId, workerId])`; la unicidad lógica por trabajador y nómina depende de cómo la aplicación crea filas.

## Datos legales en `workers`

- `rfc`, `curp`, `nss` en `workers`. Actualización desde flujos de nómina según controladores/servicios (incl. auditoría con confirmación explícita donde aplique).

## Claves foráneas destacadas

- `FinancialMovement`: `(projectId, organizationId)` → `Project(id, organizationId)`.
- `Attendance`: `(projectId, organizationId)` → `Project(id, organizationId)`.

## Campos críticos

- `Organization.planType` + `subscriptionStatus` + IDs Stripe: facturación.
- `OrganizationUser.role`: semántica admin vs operativo (`accountRole.ts`) y compatibilidad con RBAC.
- `Payroll.status`: enum `draft` | `closed` (y otros definidos en schema).

## Posibles problemas de diseño (observados en schema)

1. **UserPlan deprecado** junto a plan por organización — riesgo si código legacy consulta ambos.
2. **`isTrial` / `trialEndsAt`** en Organization con comentarios deprecated; `ensureActiveSubscription` usa también `trialEndsAt` cuando no hay suscripción Stripe vinculada (ver billing doc).
3. Modelos **snake_case** (`order_invoices`, `project_schedules`) mezclados con PascalCase en Prisma.
4. **Sin FK** explícita opcional en algunos comentarios (`UserFeedback`, etc.) según schema.
5. **Índices:** revisar volumen en `Attendance` / `FinancialMovement` según uso.
