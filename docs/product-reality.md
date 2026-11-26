# Realidad del producto (estado según código)

**Tipo de documento:** inventario factual del comportamiento actual del repositorio.  
**Ámbito:** backend Express (`backend/src/createApp.ts` y módulos), Prisma (`backend/prisma/schema.prisma`), frontend Next.js (rutas bajo `frontend/src/app` + autenticación en `frontend/src/middleware.ts` + hooks `frontend/hooks/useUserRole.ts`).  
**Fecha de referencia:** 2026-05-05.

---

## 1. Resumen del sistema (alto nivel)

### Qué tipo de software es

- **Aplicación web SaaS multitenant:** organizaciones con miembros, proyectos de construcción, trabajadores, asistencia semanal (lun–sáb), nómina por proyecto/semana, pedidos de materiales con flujo de estados y facturas, subcontratos y pagos, **libro mayor** mediante el modelo `FinancialMovement`, generación/almacenamiento de contratos y plantillas laborales/recibos, facturación vía **Stripe** (checkout, portal, webhooks).

### Para quién está hecho

- **Constructoras u operadores de obra en México:** flujo centrado en control de obra, personal, compras materiales y visibilidad financiera agregada; copy y reglas monetarias están orientadas a MXN y contexto local (p. ej. mensajes HTTP en español).

### Qué problema resuelve

- **Operación y documentación ligada a obra:** registro de asistencia, cálculo de nómina con regla documentada del séptimo día, costeo a partir del ledger financiero, pedidos de material y subcontratos, contratos/recibos en PDF donde el plan lo permita.

**LIMITACIÓN:** Este documento no describe procesos fuera del software (SAT, dispersiones bancarias, nómina fiscal oficial, etc.); solo lo que la app persiste y expone por API/UI.

---

## 2. Módulos funcionales

Cada ítem resume **solo** lo implementado.

### Organizaciones y membresía

- **Qué hace:** Crea organización (plan inicial `BASIC`, `trialEndsAt` +14 días al crear según servicio `createOrganization`). Lista organizaciones del usuario (`GET /organizations/me`). Completa onboarding (`PATCH .../complete-onboarding`). Export org con suscripción (`GET .../export`). Elimina organización en rutas declaradas (`DELETE /organizations/:id` y montaje duplicado bajo `/organization`).
- **Inputs:** JWT Supabase; header/contexto `X-Organization-Id` según middleware de organización.
- **Outputs:** JSON de organización, flags `onboardingCompleted`, `subscriptionStatus`, `planType`, `trialEndsAt`, datos Stripe en `Organization`.
- **Reglas de negocio:** Límite de organizaciones poseídas por usuario según el plan más alto entre las que posee (`getHighestPlanAmongOwnedOrganizations` + `maxOwnedOrganizations`).
- **Dependencias:** Usuarios (`User`), invitaciones, proyectos y demás datos cuelgan de `Organization`.

### Facturación (Stripe)

- **Qué hace:** Checkout (`POST /billing/create-checkout-session`), portal (`POST /billing/create-portal-session`), confirmación de sesión (`GET /billing/confirm-session`), actualización declarada (`POST /billing/update-subscription`), **webhook raw** (`POST /billing/webhook`) que actualiza `Organization` (plan, suscripción, idempotencia con `StripeWebhookEvent`). Bypass de middleware de suscripción para rutas bajo `/billing` en backend (`ensureActiveSubscription`).
- **Inputs:** Precios Stripe mapeados por env `STRIPE_PRICE_BASIC|PRO|ENTERPRISE` (+ variantes `_YEARLY`). Webhook con firma (`STRIPE_WEBHOOK_SECRET`).
- **Outputs:** Estado de suscripción en BD; `billingPendingReview` si el `price_id` no mapea (según `mapPriceIdToPlanType` + flags de entorno documentados en código).
- **Dependencias:** Acceso app en frontend condicionado a `subscriptionStatus` `active|trialing` o `trialEndsAt` vigente (`frontend/src/middleware.ts`).

### Planes comerciales (por organización)

- **Qué hace:** Definiciones en `ORGANIZATION_PLAN_DEFINITIONS` (`backend/src/core/plans/plan.service.ts`): límites `maxProjects`, `maxWorkers`, `maxUsers`, `maxOwnedOrganizations` y flags `financialAccess`, `subcontractAccess`, `globalDashboard`, `contractGeneration`, `alerts`. Guards: capacidad proyecto/trabajador/usuario (`planGuardProjectCapacity`, `planGuardWorkerCapacity`, `planGuardUserCapacity`), módulos (`planGuardFinancialAccess`, `planGuardGlobalDashboard`, `planGuardContracts`, `planGuardSubcontractAccess`).
- **LIMITACIÓN / INCONSISTENCIA DOCUMENTADA:** En código, **`BASIC` tiene `subcontractAccess: true`** (los subcontratos no están vedados por flag de plan igual que «PRO»); la restricción fuerte está en otros flags (p. ej. `financialAccess: false` en `BASIC`).

### RBAC (`RolePermission`)

- **Qué hace:** Tabla/modelo `RolePermission` por rol (`admin`, `residente`, `compras`; dueño normalizado a `admin`) y recurso (`workers`, `payroll`, `attendance`, `orders`, `projects`, `subcontracts`, `estimations`, `reports`, `contracts`, `materials`, `organization`, `financial`). Middleware `requirePermission` consulta BD con fallback org → global (`findRolePermissionWithOrgFallback`).
- **Inputs:** `RBAC_ENFORCE`, `RBAC_LOG_ONLY`.
- **Comportamiento crítico:** Si **`RBAC_ENFORCE` no es exactamente `'true'`** y **`RBAC_LOG_ONLY` no es `'true'`**, **`requirePermission` es no-op:** deja pasar todas las rutas sin comprobar permisos (código explícito en `requirePermission.ts`).

### Proyectos

- **Qué hace:** CRUD proyecto (incluye `DELETE` protegido con `projects.canDelete` cuando RBAC aplicable), datos de residente opcional (`residentUserId` validado a membresía), export resumen (`GET /projects/:id/export-summary`).
- **Costos y ledger (lectura):** `GET .../costs`, `.../financial-movements`, `.../cost-history` usan servicios de proyecto y **exigen `planGuardFinancialAccess`** (planes sin `financialAccess` → 403).
- **Ingresos:** `POST .../income` con `financial.canApprove`.

### Trabajadores

- **Qué hace:** CRUD org-wide bajo `/workers`; asignación a proyecto `/projects/:id/workers`; documentos; contratos firmados adjuntos; rutas protegidas con `ensureOrganizationPlan`, `ensureActiveSubscription`, límites de plan al crear trabajador y permisos `workers.*` cuando RBAC aplicable.

### Asistencia

- **Qué hace:** `GET /projects/:projectId/attendance?weekStart=` devuelve **todos los trabajadores asignados** con flags lun–sáb; persiste/Upsert diario por `Attendance` en `PUT` con cuerpo `weekStart` + `records`.
- **Outputs:** Objeto `{ weekStart, weekEnd, records }`.
- **Regla:** Tras guardar correctamente la asistencia, el servicio invoca **`syncPayrollItemsFromAttendanceData`** (comentarios de flujo en `attendance.service.ts`).
- **COMPORTAMIENTO CRÍTICO:** La sincronización **solo actualiza** ítems de nómina si ya existe payroll en **borrador** para esa semana; si **no hay nómina** o **no es `draft`**, devuelve `{ ok: false, reason }` **sin lanzar error**, y **`saveAttendance` no comprueba ese resultado`: la respuesta HTTP de guardado puede ser **200/éxito aunque la nómina no se haya alineado** (riesgo de desalineación asistencia vs nómina sin fallo HTTP).

### Nómina

- **Qué hace:** Generación por proyecto/semana desde asistencia y `weeklySalary`; regla documentada **6 días asistidos → 7 días pagados** (`getPaidDays` en payroll service). Persiste `Payroll` + `PayrollItems` con snapshots salarial/diario. `replacePayroll` elimina payroll anterior y régenea con `force`. Cierre (`POST .../close`), edición ítems (`PATCH .../items`), recibos PDF (rutas bajo `/payroll/.../receipts*`). Generación masiva de contratos desde plantilla con `planGuardContracts` + permisos.
- **Inputs:** Semana tipo `YYYY-MM-DD`; validators de nómina vacía → `EMPTY_PAYROLL_WARNING` / 409 salvo `/payroll/generate/force`.
- **Dependencias ledger:** Servicio/sync `payrollLedgerSync` enlaza total de nómina con `FinancialMovement` tipo payroll (según comentarios y usos en servicios).

### Pedidos de materiales y compras

- **Qué hace:** Listado por proyecto, creación, estados (`pending`, `approved`, `purchased`, `invoiced` con restricciones documentadas en `isValidMaterialOrderPatchTransition`; `purchased` solo vía registro de compra). Facturas enlazadas a proveedor. **Crea/actualiza movimientos** `FinancialMovement` al registrar compra (grep en `orders.service.ts`).
- **Plan:** Rutas incluyen suscripción pero **no** `planGuardFinancialAccess` — el comentario en `orders.routes.ts` lo indica explícitamente; **órdenes de material no están bloqueadas por el flag `financialAccess` del plan** a diferencia del tablero/resumen financiero protegidos.

### Subcontratos

- **Qué hace:** CRUD, pagos, recibos; creación de ledger en servicio (`subcontracts.service.ts`); middleware incluye **`planGuardSubcontractAccess`** (en la definición actual de planes el flag viene `true` incluso en `BASIC` — coherente con código, no con una suposición de “solo PRO”).

### Estimaciones e ingresos

- **Qué hace:** Listado/creación estimaciones residente (`estimaciones` RBAC); `mark-paid`; movimientos de ingreso en ledger (`estimations.service.ts` crea `FinancialMovement`). Agrupaciones de tipo `income` por subtipo (`anticipo`, `estimacion`) para el modelo de utilidad documentado en `projectCost.service.ts`.

### Reportes

- **Qué hace:** `GET /reports/financial-dashboard` (requiere permiso `reports.canView`, `planGuardGlobalDashboard`), `GET /reports/projects/:id/financial-summary` (`planGuardFinancialAccess`), `GET /reports/weekly-summary` (permiso `payroll.canView`).
- **Dependencias:** Cálculos alineados con `calculateProjectCost` donde aplica.

### Residente (`/projects/.../resident-summary`)

- **Qué hace:** Resumen agregado para residente sin `requirePermission` en ruta (**solo membresía a org + suscripción middleware**).

### Materiales catálogo, proveedores, almacenamiento, exportaciones

- **Materiales:** búsqueda con permiso `materials.canView` (montaje en rutas propias).
- **Proveedores / pagos a proveedor / storage / export:** presentes en `createApp`; detalle granular omitido aquí si no fue necesario para los flujos pedidos — **LIMITACIÓN:** no auditado archivo por archivo en esta pasada para evitar extrapolación sin lectura directa.

### Contratos rápidos, legales, plantillas laborales/recibos

- **Contratos:** Lista, preview, generación, bulk, regeneración; plantillas custom bajo `/contracts/templates`; plan guard en generaciones que lo requieren. Permisos `contracts.*` en rutas que los declaran.

### Admin plataforma, feedback, solicitud demo, cron interno

- **Admin `/admin`:** Cadena `authenticateUser` + `requirePlatformAdmin` + rutas administrativas internas (producto empresa, no tenant).
- **Feedback `POST /feedback`:** Solo autenticación + rate limit.
- **`POST /demo-request`:** Sin auth; límites por IP/email.
- **`POST /internal/cron/trial-emails`** y **`/internal/cron/usage-risk`:** **Sin `authenticateUser` en `createApp.ts`.** → **RIESGO:** cualquiera que pueda llegar al endpoint puede dispararlos si la URL es pública; mitigación operativa debe ser red/secret (no aparece secreto obligatorio en el fragmento revisado).

### Frontend (pantallas reales `(app)`)

- Shell en `frontend/src/app/(app)/layout.tsx` → `AppShellProviders`; permisos vía **`GET /permissions/me`** cargado en proveedor (`useUserRole`). Vistas: dashboard (variantes rol), proyectos/detalle/pestañas (órdenes, trabajadores, asistencia, subcontratos, estimaciones si permiso financiero…), trabajadores, nómina, historial finanzas globales (`/financial` usando `reports.canView`), configuración (`config/*`: usuarios, invitaciones, permisos, billing, contratos/recibos), materiales (`/materials` **redirige si no `orders.canView`** — **acople UI** entre catálogo y permiso de pedidos).
- Middleware Next.js: público `/`, `/login`, `/register`, `/demo`, `/demo-access`, onboarding, invitaciones, `/billing/success`; resto requiere sesión; **gates de onboarding + suscripción** alineados con backend en lo esencial; cache cookie `ORG_GATE`; **LIMITACIÓN:** rutas **`/demo`** están excluidas de gates — la demo puede no reflejar paridad absoluta de producto (`demo-parity` del repo sigue aplicando cuando se cambie código de producto).

---

## 3. Flujos reales del sistema

### Flujo: Asistencia → nómina → costos (ledger)

1. Usuario **asigna trabajadores** al proyecto (`WorkerProject`).
2. **Registra asistencia** `PUT /projects/:id/attendance` (requiere plan + suscripción; **sin `requirePermission` de asistencia** en rutas cuando RBAC desactivado no hay matriz efectiva por API para asistencia).
3. Persistencia en `Attendance` + respuesta arma semana Lun–Sáb.
4. Opcional pero automático tras guardado: **`syncPayrollItemsFromAttendanceData`**:
   - Requiere **payroll existente** para esa semana y estado **`draft`**.
   - Si no existe: **silencioso desde el punto de vista HTTP** → **COMPORTAMIENTO INCONSISTENTE** con la expectativa “asistencia siempre mueve montos”.
5. Usuario (o proceso) ejecuta **`POST .../payroll/generate`** para crear payroll si no existe (lee asistencia, valida salarios semanales, crea ítems, escribe ledger vía rutas/sync documentadas).
6. Ajustes manuales con `PATCH .../items`, cierre con `POST .../close`.
7. **Costos obra:** `calculateProjectCost` agrupa **`FinancialMovement`** por `type`; nómina entra como suma tipo `payroll`; materiales `material`; subcontratos prioriza ledger tipo `subcontract` y si no hay montos usa suma **`paidAmount`** en tabla `Subcontract`; `expense|adjustment` → `otherCosts`; utilidad declarada **`estimacion - totalCost`** (anticipo no cuenta como ganancia según comentarios en servicio).

**Qué puede fallar:** errores DATA_GUARD lanzan **500 en guardado asistencia**; nómina vacía → **409** con código especial si no fuerzas; inconsistencias ledger pueden devolver errores tratados por controladores payroll (p. ej. `respondPayrollLedgerInconsistency` referenciado en controller).

### Flujo: Suscripción → acceso UI

1. Frontend `middleware.ts` llama **`GET /organizations/me`** sin org header y elige mejor org (`pickBestOrgFromMe`).
2. Requiere `onboardingCompleted`.
3. Excepción **permite `/config/billing` sin suscripción activa**.
4. Si Stripe no `active|trialing` y **`trialEndsAt` vencido**, redirección a `/config/billing`.
5. Backend complementa con **`ensureActiveSubscription`:** sin acceso → **402** en mutaciones salvo lista blanca (`/organizations/me`, `POST /billing/create-checkout-session`, `GET /user/plan`); **GET** permitido salvo rutas consideradas “alto valor” (descargas, exportaciones, URLs firmadas, etc. — archivo `ensureActiveSubscription.ts`).

**COMPORTAMIENTO INCONSISTENTE:** `GET .../projects/:projectId/attendance` **no** incluye `ensureOrganizationPlan` ni `ensureActiveSubscription` → **usuario sin suscripción activa podría leer asistencias** manteniendo solo auth + membresía; el **PUT sí** lleva middleware de suscripción. → **GAP seguridad/percepción de producto.**

### Flujo: Onboarding empresa

1. Registro/login Supabase → middleware fuerza onboarding si no hay org o no está completo.
2. `POST /organizations` crea org con **`trialEndsAt` +14 días** desde servicio creación.
3. `PATCH .../complete-onboarding` marca completado (`organizations.controller`/servicios — flujo típico en docs existentes).

---

## 4. Limitaciones y comportamientos críticos

| Tema | Evidencia / impacto |
|------|---------------------|
| Sincronización asistencia → nómina | **Sin error HTTP si no hay payroll en draft**: `syncPayrollItemsFromAttendanceData` devuelve `ok: false`; `saveAttendance` no revisa ese valor. |
| RBAC efectivo depende del entorno | Si `RBAC_ENFORCE`≠`true` y sin `RBAC_LOG_ONLY`: **middleware `requirePermission` no filtra.** UI puede ocultar acciones usando `/permissions/me`, pero **API permite** llamadas si el llamante conoce el endpoint. |
| `/permissions/me` protegido con `organization.canView` cuando RBAC sí aplica | Estructura circular posible si un rol no tiene ese permiso y `RBAC_ENFORCE=true`; el arranque dependerá del **seed** de BD. |
| Asistencia GET sin gate de suscripción | Ver sección flujos. |
| Documentación legacy `docs/API_ENDPOINT_PERMISSION_MAP.md` | **Está obsoleta** vs rutas como `projects.routes.ts` que ya muestran `requirePermission`; no usar solo ese MD como verdad sin contrastar rutas TS. |
| Cron internos sin auth en app | Rutas públicas desde el punto Express salvo infraestructura. |
| Stripe price desconocido | `billingPendingReview` y alertas webhook (código Stripe); cliente podría quedar en estado inconsistente comercial hasta corrección manual. |
| Demo (`/demo/*`) | Comportamiento y datos pueden ser mocks; diferente de app autenticada. |

---

## 5. Permisos y roles (realidad vs expectativa)

### Cómo funciona RBAC cuando está encendido

- Matriz BD `RolePermission`, normalización rol admin para dueños (`isAccountAdminRole`).
- Bypass explícito en middleware si vars de entorno no activan modo enforce/log.

### Rutas destacadas **sin** `requirePermission` (API aún granular)

- **Asistencia:** **ningún** recurso `attendance.*` aplicado en `attendance.routes.ts`.
- **Proyectos `GET /` y `GET /:id`:** sin `projects.canView`.
- **`GET /projects/:id/export-summary`:** sin permiso granular listado en cadena revisada (ver archivo de rutas).
- **Resident summary:** sin permiso recurso específico.
- Todas igualmente exigen autenticación + contexto organización donde el middleware está montado **excepto** las excepciones documentadas (`/organizations/me`, billing allowlist).

### Frontend

- `usePermissions` construye capacidades desde **`GET /permissions/me`**; páginas **ocultan navegación/acciones** según estas flags (**parcialización defensiva**) pero deben combinarse con `RBAC_ENFORCE` backend para garantía fuerte.

### Variables de entorno relevantes

- `RBAC_ENFORCE`, `RBAC_LOG_ONLY` (`requirePermission.ts`).
- Vars Stripe/TUVIA públicas como `NEXT_PUBLIC_API_URL`.
- Cron y alertas Stripe opcionales (archivo webhook/admin).

---

## 6. Sistema de planes y billing — qué bloquea vs qué no

| Área | Bloqueo típico (evidencia) |
|------|----------------------------|
| Suscripción Stripe inactiva y trial local vencido | **402 mutaciones API** (`ensureActiveSubscription`); redirects UI a billing (middleware Next). |
| Plan `BASIC` | **Sin acceso financiero profundo**: `financialAccess:false` ⇒ `403` en `planGuardFinancialAccess`; **sin** dashboard global (`globalDashboard:false`). |
| Contratos/generación PDF | `contractGeneration:false` en `BASIC` ⇒ **403** vía `planGuardContracts`. |
| Capacidades numéricas | Límites de proyectos, trabajadores, usuarios, orgs poseídas (`planGuard*`). |
| Pedidos materiales | **No** gated por `planGuardFinancialAccess` (comentario `orders.routes.ts`). |

**Frontend:** componentes pueden leer **`/user/plan`**/`useOrganizationPlan` (hooks documentados); deben revisarse vistas concretas para duplicidades con backend (LIMITACIÓN: no se revisó cada componente contra cada endpoint en esta pasada única).

---

## 7. Modelo de costos (obra)

Implementado principalmente en `projectCost.service.ts` (+ `calculateProjectCost`):

- **Incluye:** `payrollCost` desde ledger tipo `payroll`; `materialsCost` desde ledger `material`; `subcontractsCost` del ledger **`subcontract` si suma > 0**, si **no**, suma tabla `Subcontract.paidAmount`; otros movimientos `expense|adjustment` acumulan `otherCosts`.
- **`totalCost`** = suma costos directos (nómina+materiales+subcontratos) + `otherCosts`.
- **`marginVsBudget`:** `budget` (campo proyecto) menos `totalCost`.
- **`profit` (utilidad declarada por código):** `ingresos por estimaciones` (`income` subtipo estimación) menos `totalCost`; **anticipo no entra como utilidad**.
- **`dineroDisponible`/`ingresosReales`:** aparecen como campos adicionales en `getProjectCostSummary`; derivados del mismo cálculo (ver `projects.service.ts` zona resumen si se necesita auditoría campo a campo).

### Qué NO es (dentro del alcance código)

- No es contabilidad de impuestos, ni CFDI, ni nómina IMSS automatizada oficial; campos INFONAVIT/IMSS en ítems de nómina son **captura/cálculo de descuentos** en remoción líquido del item, según rutas payroll (no equivalen por sí solos a obligaciones legales).

---

## 8. Qué puede venderse del producto — valor REAL

| Feature real | Cómo venderlo (beneficio) | Madurez |
|--------------|---------------------------|---------|
| Multitenancy organizaciones Stripe + onboarding | Una cuenta empresarial consolidada para varias personas con mismo contexto económico. | ⚠️ Parcial — revisar **`RBAC_ENFORCE`** en prod y rutas públicas cron. |
| Proyectos con residente opcional | Visibilidad y responsabilidad compartidas en obra (API resident summary). | ✅ Sólido en alcance código |
| Trabajadores con documentos/legal fields | Expediente ligado para contratos/recibos. | ✅ Sólido |
| Asistencia semanal Lun–Sáb con persistencia día a día | Base operativa antes de pagar. | ⚠️ Parcial — **sync con nómina silenciosa** + **GET asistencia sin gate suscripción**. |
| Nómina con regla séptimo día editada desde UI/API | Formaliza método de pago semanal dentro de herramienta. | ✅ Sólido con salvedades cuando no hay payroll aún cerrado/sync |
| Recibos de nómina PDF (rutas dedicadas + métricas) | Evidencias entregables a personal. | ⚠️ Parcial — validar proceso generación/async en tus entornos |
| Órdenes de material con estados/facturas y costo ledger | Une compras ejecutadas al costo de obra real. | ✅ Sólido |
| Subcontratos con pagos y ledger | Cobertura subcontracting en costeo. | ⚠️ Parcial comercialmente — **planes declaran BASIC con mismo flag subcontract que PRO/E** (mensaje debe ser técnico, no sobreamplificar “solo empresa”). |
| Reportes/dashboard financiero (donde flags lo permitan) | Visión consolidada ejecutiva cuando plan desbloqueado. | ✅ Sólido dentro de modelo contable definido aquí |
| Contratos obra + laborales/quick + plantillas | Entrega contractual acelerada bajo límites de plan. | ✅ Sólido donde `contractGeneration=true` |

---

## 9. Riesgos de sobrepromesa (marketing/legal)

No afirmar en ventas públicas sin QA adicional:

- **“RBAC granular empresarial”** si producción tiene `RBAC_ENFORCE=false` (comportamiento real permitiría llamadas fuera del rol solo con JWT válido).
- **“La asistencia siempre actualiza la nómina automáticamente”** → **falso**: solo cuando existe payroll en **draft** para esa semana.
- **“Todo el equipo ve solo lo que debe”** confiando solo en UI — depende backend como arriba.
- **“Bloqueo total sin pago desde el día 1”** — GET asistencias y algunas lecturas con suscripción laxa muestran maticidad.
- **“Subcontratos solo en planes superiores”** — código actual de definición de planes no lo respalda.
- **Costo = verdadero resultado fiscal/regulatorio:** el sistema modela ledger interno útil gerencialmente, **no declaraciones oficiales**.

---

## 10. Capacidades claves (resumen ejecutivo)

1. Gestión multitenant por organización con Stripe y período inicial de trial local típico a 14 días en creación.
2. Alta y operación de obras (`Project`) con techo configurable por plan.
3. Plantilla/seguimiento laboral (`Worker`), asignaciones por proyecto.
4. Registro semanal de asistencia Lun–Sáb con persistencia día a día.
5. Generación y edición de nómina por semana/obras con política mexicana declarada **6 presentes pagan 7 días**.
6. Costeo central sobre **movimientos financieros**, pedidos materiales que impactan materiales ledger, subcontratos con política ledger vs tabla legacy.
7. Estimaciones/ingresos con subtipos anticipo vs estimación y utilidad modelo explícito.
8. Contratos/recibos y motor legal donde el plan permite generación PDF.
9. UI que combina rutas middleware + matriz RBAC cargada cuando backend la expone efectivamente.

---

### Paridad `/demo`

**No verificado en esta pasada archivo por archivo.** Si cambias producto, revisar mirrors bajo `frontend/src/app/demo/`, mocks `demoApiHandlers` / `resolveDemoApi`, y hooks con `useIsDemoRoute` según `.cursor/rules/demo-parity.mdc`.

---

### Deploy (Render)

Cualquier ajuste de permisos o exposición (`RBAC_*`, rutas cron, Stripe webhook) debe **validarse desplegado** en Render (servicios api/web correlativos tras push), no únicamente en local.
