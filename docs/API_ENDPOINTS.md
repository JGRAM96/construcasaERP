# Tuvia - API Endpoints

## Base URL

- **Local**: `http://localhost:3000` (o `PORT` del backend)
- **Producción**: `https://tuvia-api.onrender.com`

---

## Autenticación

Todas las rutas protegidas requieren:

- `Authorization: Bearer <JWT>` (token de Supabase Auth)
- `X-Organization-Id: <uuid>` (opcional si el usuario tiene una organización; si no se envía, se usa la primera)

---

## 1. Health

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | `/health` | No | Health check |

**Response**: `{ status: 'ok', service: 'constructor-contratos-obra' }`

---

## 2. Contratos

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | `/contracts` | Sí + org | Lista contratos de la organización (`X-Organization-Id`); aislamiento multi-tenant |
| GET | `/contracts/variables` | Sí + org | Catálogo de variables para plantillas (`worker`, `project`, `salary`, `dates`) |
| POST | `/contracts/preview` | Sí | Preview texto (sin PDF). **Plantilla HTML:** `{ template, workerId, projectId }` → `{ contractText }`. **Ensamblado:** `{ contract_type, data, selected_clause_codes? }` |
| POST | `/contracts/generate` | Sí | Genera PDF |
| POST | `/contracts/regenerate/:id` | Sí | Nuevo contrato + PDF a partir de uno existente (no modifica el original). Body opcional: `{ formData?, selected_clause_codes? }` |

**Plan guard**: FREE: 3 contratos rápidos/mes; PLUS: contratos obra; PREMIUM: avanzados.

---

## 3. Legal (cláusulas)

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | `/legal/options` | Sí | Opciones por contractType, clientType |
| GET | `/legal/variables` | No | Variables por clauseCode |

---

## 4. Quick Contract

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | `/quick-contract/form` | No | Formulario del contrato rápido |
| POST | `/quick-contract/preview` | Sí | Preview contrato rápido |
| POST | `/quick-contract/generate` | Sí | Genera contrato rápido |

---

## 5. Usuario

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | `/user/plan` | Sí | Plan del usuario (contractsUsed, contractsLimit) |

---

## 6. Organizaciones

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| POST | `/organizations` | Sí | Crear organización |
| GET | `/organizations/me` | Sí | Mis organizaciones |
| GET | `/organizations/:id/export` | Sí | Exportar datos (JSON). Miembro de la org; header `X-Organization-Id` = `:id` |
| GET | `/export/pdf` | Sí | Informe PDF de negocio: proyectos, trabajadores, nómina, contratos. Header `X-Organization-Id` (o query `organizationId`) o primera membresía |
| DELETE | `/organizations/:id` | Sí | Eliminar organización en cascada + archivos Storage. Solo propietario o rol `admin` |

**Alias** (misma lógica): `GET /organization/:id/export`, `DELETE /organization/:id`

**Body POST**: `{ name: string }`  
**Response GET `/me`**: `{ organizations: [{ id, name, role }] }`  
**Export JSON**: descarga `application/json` con proyectos, trabajadores, nóminas, contratos, movimientos financieros, proveedores, invitaciones y plantillas custom.  
**Export PDF** (`GET /export/pdf`): respuesta `application/pdf`, adjunto `informe-organizacion-<nombre>-<fecha>.pdf`.

---

## 7. Usuarios de organización

**Requerido**: `requirePermission('organization', 'canEdit')`

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | `/organization/users` | Sí | Lista `{ users, invitations }` |
| PATCH | `/organization/users/:userId/role` | Sí | Rol: `admin` \| `residente` \| `compras` \| `member` (no propietario) |
| DELETE | `/organization/users/:userId` | Sí | Quitar miembro (no propietario; no auto-eliminación) |
| POST | `/organization/invite` | Sí | Body `{ email, role? }` — invitación por email |
| POST | `/organization/invitations/:id/resend` | Sí | Renueva token y caducidad (+7 días) |
| DELETE | `/organization/invitations/:id` | Sí | Cancela invitación pendiente |

---

## 8. Permisos (RBAC)

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | `/permissions` | Sí | Lista todos (admin) o del rol actual |
| GET | `/permissions/me` | Sí | Permisos del rol actual |
| PATCH | `/permissions/:id` | Sí | Actualizar permiso (solo admin) |

**Response GET /me**: `{ permissions: [{ id, role, resource, canView, canCreate, canEdit, canDelete, canApprove }] }`

---

## 9. Proyectos

| Método | Ruta | Auth | RBAC | Descripción |
|--------|------|------|------|-------------|
| GET | `/projects` | Sí | - | Lista proyectos |
| POST | `/projects` | Sí | projects canCreate | Crear proyecto |
| GET | `/projects/:id` | Sí | - | Detalle proyecto |
| GET | `/projects/:projectId/costs` | Sí | - | Costos del proyecto |
| GET | `/projects/:projectId/cost-history` | Sí | - | Historial por semana (lunes): `payroll`, `materials`, `subcontracts`, `total` (movimientos ledger) |
| PATCH | `/projects/:id` | Sí | - | Actualizar proyecto |
| DELETE | `/projects/:id` | Sí | projects canDelete | Eliminar proyecto |

---

## 10. Estimaciones

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | `/projects/:projectId/estimations` | Sí | Lista estimaciones |
| POST | `/projects/:projectId/estimations` | Sí | Crear estimación |

---

## 11. Resident summary

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | `/projects/:projectId/resident-summary` | Sí | Resumen para dashboard residente |

---

## 12. Trabajadores

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | `/projects/:projectId/workers` | Sí | Lista trabajadores del proyecto |
| GET | `/projects/:projectId/workers/available` | Sí | Trabajadores disponibles (no asignados) |
| POST | `/projects/:projectId/workers` | Sí | Crear trabajador |
| POST | `/projects/:projectId/workers/:workerId` | Sí | Asignar trabajador |
| DELETE | `/projects/:projectId/workers/:workerId` | Sí | Desasignar trabajador |
| GET | `/workers/:id` | Sí | Detalle trabajador |
| PATCH | `/workers/:id` | Sí | Actualizar trabajador |
| DELETE | `/workers/:id` | Sí | Eliminar trabajador |
| POST | `/workers/:id/documents` | Sí | Upsert documento (nss, rfc, curp, ine, contract) |
| GET | `/workers/:id/contracts` | Sí | Historial `WorkerContract` (`workerContracts[]`: obra, plantilla, `pdfUrl`, `createdAt`) |

**Body POST documents**: `{ documentType, textValue?, fileUrl? }`

---

## 13. Pedidos de material

| Método | Ruta | Auth | RBAC | Descripción |
|--------|------|------|------|-------------|
| GET | `/projects/:projectId/orders` | Sí | - | Lista pedidos |
| POST | `/projects/:projectId/orders` | Sí | orders canCreate | Crear pedido |
| PATCH | `/orders/:id/status` | Sí | orders canApprove | Cambiar estado (pending→approved→purchased→invoiced) |
| POST | `/orders/:id/invoice` | Sí | - | Registrar factura |

**Body POST orders**: `{ items: [{ materialName, unit, quantity, note? }], notes? }`  
**Body PATCH status**: `{ status, totalAmount?, invoiceBase64? }` (totalAmount e invoiceBase64 para purchased)

---

## 14. Asistencia

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | `/projects/:projectId/attendance` | Sí | Obtener asistencia |
| PUT | `/projects/:projectId/attendance` | Sí | Upsert asistencia (bulk) |

---

## 15. Nómina

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| POST | `/projects/:projectId/payroll/generate` | Sí | Body `{ weekStart, autoGenerateContracts?, contractTemplateId? }`. Si `autoGenerateContracts: true` y la nómina es **nueva** (`created: true`), genera contratos en bloque (misma lógica que `POST /payroll/:id/generate-contracts`; plantilla por defecto = última contract de la org). Resp. puede incluir `autoContracts` |
| POST | `/payroll/generate/force` | Sí | Igual que generate + opciones `autoGenerateContracts`, `contractTemplateId` |
| POST | `/projects/:projectId/payroll/replace` | Sí | Reemplazar nómina |
| GET | `/projects/:projectId/payroll` | Sí | Lista nóminas |
| GET | `/payroll/:id` | Sí | Detalle nómina |
| POST | `/payroll/:id/generate-contracts` | Sí | Body `{ templateId }`; contratos desde plantilla para ítems sin `WorkerContract` (misma obra+plantilla). Resp. `{ successCount, skippedCount, failed[] }` |
| POST | `/payroll/:id/close` | Sí | Body opcional `{ autoGenerateContracts?, contractTemplateId? }`. Si `autoGenerateContracts: true` y el cierre pasa de borrador a cerrado (`alreadyClosed: false`), ejecuta generación masiva de contratos. Resp. puede incluir `autoContracts` y `alreadyClosed` |

---

## 16. Reportes

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | `/reports/financial-dashboard` | Sí | Totales de organización: presupuesto, costos (nómina, materiales, subcontratos, otros), variación, ingresos y utilidad; detalle por obra |
| GET | `/reports/projects/:id/financial-summary` | Sí | Resumen financiero (budget, materialsCost, laborCost, etc.) |

---

## 17. Materiales

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | `/materials/search?q=...` | No | Búsqueda en catálogo |

---

## Orden de montaje en app.ts

```
/health
/contracts
/legal
/quick-contract
/user
/projects (estimations, resident, projects, workers, orders, attendance, payroll)
/workers
/orders
/payroll
/reports
/organizations
/organization
/materials
/permissions
```
