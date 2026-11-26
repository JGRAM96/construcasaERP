# Análisis de endurecimiento del sistema

**Fecha:** 7 de marzo de 2026  
**Objetivo:** Auditoría técnica diagnóstica antes de implementar el sistema multiusuario completo.  
**Alcance:** backend, frontend, Prisma, Render, Supabase.  
**No se ha modificado código; solo diagnóstico.**

---

## 1️⃣ Arquitectura general

### Mapa del sistema

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  FRONTEND (Next.js)                                                         │
│  - /contract-builder, /quick-contract, /contracts, /projects               │
│  - Supabase Auth (login/session)                                            │
│  - apiClient → Bearer token + X-Organization-Id                             │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  API BACKEND (Node.js / Express)                                            │
│  - /contracts, /legal, /quick-contract, /user, /projects                    │
│  - /organizations, /materials                                               │
│  - authenticateUser (Supabase JWT)                                          │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  PRISMA ORM                                                                 │
│  - Clause, Contract, ContractTemplate, ContractArchetype                    │
│  - Organization, OrganizationUser, Project                                  │
│  - Worker, Attendance, Payroll, MaterialOrder                              │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  SUPABASE POSTGRESQL                                                        │
│  - DATABASE_URL / DIRECT_URL                                                │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  RENDER DEPLOYMENT                                                          │
│  - Build: prisma generate && tsc && puppeteer browsers install chrome       │
│  - Start: node dist/app.js                                                 │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Flujos principales

| Flujo | Descripción | Componentes |
|-------|-------------|-------------|
| **Autenticación** | Usuario → Supabase Auth → JWT en header Authorization | auth.middleware, supabase.auth.getUser |
| **Generación contratos** | POST /contracts/generate → contractAssembler → pdfService → PDF | contract.controller, contractAssembler, pdf.service |
| **CRM de obras** | /projects CRUD, workers, orders, attendance, payroll | projects.*, workers.*, orders.*, attendance.*, payroll.* |
| **PDF** | Puppeteer (o Playwright) → HTML template → page.pdf() | pdf.service, contractTemplate.html |

### Dependencias entre módulos

- **contracts** → contractAssembler, pdfService, legalEngine (implícito vía cláusulas)
- **legal** → legalEngine, clause.service
- **quick-contract** → quickContract.service, pdfService
- **construction** → projects, workers, orders, attendance, payroll, reports
- **organizations** → OrganizationUser, Project.organizationId
- **Contract** → User (userId), sin organizationId

---

## 2️⃣ Tipado TypeScript

### Problemas detectados

| Archivo | Problema | Riesgo |
|---------|----------|--------|
| `contractAssembler.service.ts` | `signatureClause: any \| null` (workaround para evitar `never`) | Bajo |
| `quickContract.service.ts` | `signatureClause: any \| null` | Bajo |
| `importSystemData.ts` | `data as any` en ContractArchetype upsert | Medio |
| `contract.controller.ts` | `contract_type as any` en VALID_CONTRACT_TYPES.includes | Bajo |
| `legal.controller.ts` | `clientType as ClientType` sin validación estricta | Bajo |

### Variables/funciones sin tipo explícito

- `getReadableErrorMessage(error: unknown)` — retorno inferido, aceptable
- `replaceVariables(template, formData)` — parámetros tipados, retorno inferido
- Varios handlers `(req, res)` donde `req.user` depende de extensión Express

### Recomendaciones de tipado

1. Crear tipo `SignatureClause` compartido en lugar de `any`.
2. Evitar `as any` en importSystemData; tipar el objeto de update/create.
3. Usar `ContractType` de forma consistente en validaciones.
4. Archivos a revisar: `contract.controller.ts`, `legal.controller.ts`, `importSystemData.ts`.

---

## 3️⃣ Prisma y base de datos

### Schema revisado

#### Relaciones correctas

- User ↔ Contract (userId)
- Organization ↔ OrganizationUser ↔ User
- Project ↔ Organization (organizationId)
- Project ↔ Worker, MaterialOrder, Payroll, FinancialMovement
- Worker ↔ Attendance, PayrollItem

#### Problemas detectados

| Modelo/Elemento | Problema | Riesgo |
|-----------------|----------|--------|
| **UserPlan** | Sin `updatedAt` | Bajo |
| **Clause** | Sin `updatedAt` en schema; migración `dynamic_clause_engine` no lo incluye | Medio |
| **Contract** | Sin `organizationId`; no está asociado a organización | **Alto** |
| **Contract** | `pdfPath` guarda ruta local; en Render puede no ser persistente | Medio |
| **Project** | Sin `updatedAt` | Bajo |
| **MaterialOrder** | Sin `updatedAt` | Bajo |
| **OrderInvoice** | Sin relación explícita con Project para filtrar por org | Medio |

#### Índices potencialmente faltantes

- `Contract.userId` — consultas por usuario; considerar índice si hay muchos contratos.
- `Project.organizationId` — ya implícito en FKs.
- `Attendance.workerId + date` — existe `@@unique([workerId, date])`.

#### Claves foráneas

- Correctas en Organization, OrganizationUser, Project, Worker, etc.
- Contract.userId → User; Contract sin organizationId.

### Riesgos de inconsistencia

1. **Contract sin organizationId:** Los contratos no están vinculados a organizaciones; en multi-tenant no se puede filtrar por organización.
2. **PdfPath local:** En Render el filesystem puede ser efímero; la ruta guardada puede dejar de ser válida.

---

## 4️⃣ Migraciones Prisma

### Estado de las migraciones

| Migración | Contenido relevante | Coherencia con schema |
|-----------|---------------------|------------------------|
| `init` | clauses con contract_type, clause_order, clause_template, updated_at | **Obsoleta** — estructura antigua |
| `dynamic_clause_engine` | DROP clauses, nueva estructura (category, title, clause_text, contract_types) | Coherente con schema actual |
| `add_clause_resume` | ADD COLUMN resume | Coherente |
| `add_contract_id_and_text` | contract_id, contract_text | Coherente |

### Divergencias detectadas

1. **Clause.created_at:** La migración `dynamic_clause_engine` crea `created_at` pero no `updated_at`. El schema actual de Clause no define `updatedAt`. El bootstrap repara `created_at` si falta.
2. **Bootstrap vs migraciones:** El bootstrap usa raw SQL para añadir `created_at` a tablas que podrían no tenerla según migraciones antiguas.

### Riesgo

- Si se ejecuta `prisma migrate reset` o se crea una BD desde cero, el schema debería aplicarse correctamente.
- Las migraciones históricas tienen estructuras obsoletas (init) que fueron reemplazadas; no afectan si no se reaplican.

---

## 5️⃣ Bootstrap del sistema

### Archivos

- `backend/src/system/bootstrapSystem.ts`
- `backend/src/system/seeds/importSystemData.ts`

### Análisis

| Aspecto | Estado | Detalle |
|---------|--------|---------|
| **Fallos silenciosos** | Riesgo medio | Errores se loguean pero el arranque continúa; el seed puede no ejecutarse. |
| **Datos duplicados** | Bajo | Usa `upsert` por clave única; evita duplicados. |
| **Múltiples instancias** | Riesgo medio | Varias instancias pueden ejecutar seed en paralelo; `upsert` mitiga pero no es atómico a nivel de “primera ejecución”. |
| **Rutas frágiles** | **Alto** | `DATA_DIR = path.resolve(__dirname, "../../../../data")` — En build de TypeScript, `__dirname` apunta a `dist/system/seeds/`, por lo que `../../../../data` desde `backend/dist/system/seeds/` es `backend/data` o raíz del proyecto. Si la estructura de carpetas difiere en Render, puede fallar. |
| **Dependencia de fs** | Medio | Requiere que `data/` exista en el filesystem; en algunos entornos cloud puede no estar presente. |

### Recomendaciones

1. Usar `path.join(process.cwd(), 'data')` o variable de entorno `DATA_DIR` para mayor portabilidad.
2. Añadir verificación explícita de existencia de `DATA_DIR` antes del seed.
3. Considerar un mecanismo de bloqueo o marca “seed ejecutado” para evitar races con múltiples instancias.

---

## 6️⃣ Seed de datos (CSV)

### Archivos en `data/`

- clauses.csv, clauses_laboral.csv
- archetypes.csv, contract_archetypes_laboral.csv
- variables.csv, clause_variables_laboral.csv
- contract_templates_laboral.csv
- contract_template_sections.csv, contract_template_clauses.csv, contract_template_variables.csv
- quick_contract_form.csv
- materials.csv

### Validación actual

- `parseArray`, `parseBool`, `normalizeVariable`, `normalizeTypeSat`, `nullIfDash` ofrecen cierta normalización.
- Filas con `clauseCode` vacío se omiten.
- No hay validación de tipos ni longitud máxima de strings.
- No hay rollback en caso de error parcial.

### Consistencia con schema

- Los CSV usan camelCase y snake_case alternados; el import normaliza con `row.clause_code ?? row.clauseCode`.
- Los nombres de columnas coinciden con los campos esperados por Prisma.

### Recomendaciones

1. Validar existencia de referencias (p. ej. sectionCode en clauses que exista en sections).
2. Definir un orden de importación estricto para dependencias entre tablas.
3. Añadir manejo de errores por fila con reporte de filas fallidas.

---

## 7️⃣ Manejo de errores en backend

### Try/catch

- Los controllers principales (contract, legal, projects, etc.) tienen `try/catch` y envían 500 con mensaje.
- El global error handler captura errores no manejados y devuelve 500.

### Promesas sin await

- No se detectaron promesas descuidadas en los flujos principales analizados.
- `startServer()` no usa `await` pero es síncrono después del arranque.

### Posibles 500 silenciosos

- Errores de Prisma: se propagan, el catch los convierte en 500; el stack se loguea pero no se envía al cliente (correcto).
- Puppeteer: si `browser.launch()` o `page.pdf()` fallan, el catch del controller devuelve 500; sin timeout explícito.

### Riesgo de crash

- `fs.readFileSync` en pdf.service: si el template no existe, lanza y puede tumbar el proceso si no hay catch en el call stack.
- El controller de contracts tiene try/catch alrededor de `generateContract`, por lo que el error se captura.
- `prisma.$queryRawUnsafe("SELECT 1")` en startServer: si falla, solo se loguea; no impide que el servidor escuche.

---

## 8️⃣ Servicios críticos

### contractAssembler.service.ts

- No depende de `null` de forma insegura; usa `clausesByCategory.get() ?? []`.
- Si falta una cláusula: se omite de la sección correspondiente; el contrato se genera con las disponibles.
- Si una variable está vacía: `replaceVariables` la sustituye por `''`; no rompe el ensamblado.
- **Riesgo bajo.**

### quickContract.service.ts

- Similar; usa `clausesBySection.get() ?? []`.
- Variables vacías se reemplazan por cadena vacía.
- **Riesgo bajo.**

### legalEngine.service.ts

- `extractVariables` con `text.matchAll` puede devolver vacío; se maneja con `uniqueVars.length === 0`.
- `getAvailableClauses` depende de Prisma; si la BD falla, la excepción se propaga.
- **Riesgo bajo.**

### pdf.service.ts

- `contractText` vacío: `contractTextToHtml('')` genera HTML mínimo; el template sigue siendo válido.
- Si `{{CONTRACT_CONTENT}}` no se reemplaza (bug): quedaría literal en el HTML; bajo impacto visual.
- Puppeteer: si Chrome no está disponible (p. ej. en Render sin setup correcto), puede fallar.
- **Riesgo medio** por dependencia de Chrome/Puppeteer en el entorno.

---

## 9️⃣ Generador de PDF

### Puppeteer

- No hay `timeout` explícito en `page.pdf()`; Puppeteer tiene timeouts por defecto.
- Si el renderizado se cuelga, la petición HTTP puede expirar antes que Puppeteer.
- `browser.close()` está en `finally`, por lo que se cierra aunque falle el PDF.
- En Render, `--no-sandbox` y `--disable-dev-shm-usage` son necesarios; el build instala Chrome.

### Template

- Si `contractText` es null/undefined, `contractTextToHtml` recibiría un valor no string; posible error en runtime.
- El controller siempre pasa `contractText` como string tras `assembleContract`; riesgo bajo.
- No hay validación de HTML generado; un `contractText` con caracteres extraños podría afectar el resultado, pero no suele crashear.

### Dependencias frágiles

- Ruta del template: `path.join(process.cwd(), 'src', 'templates')` — En producción compilada, `process.cwd()` es la raíz del proceso; si el build no incluye `src/templates`, fallaría. El build actual no copia explícitamente los templates; conviene verificar que existan en el artefacto de deploy.

---

## 🔟 Seguridad del sistema

### Endpoints sin autenticación

| Endpoint | Autenticación | Riesgo |
|----------|---------------|--------|
| GET /health | Ninguna | Bajo (solo health check) |
| GET /legal/variables | **Ninguna** | Medio — Expone variables de cláusulas por clauseCode |
| GET /quick-contract/form | **Ninguna** | Bajo — Estructura del formulario; sin datos sensibles |
| GET /materials/search | **Ninguna** | Medio — Lista materiales; podría usarse para exploración |
| POST /contracts/* | Sí | - |
| POST /legal/options | Sí | - |
| GET /projects/* | Sí | - |

### Validaciones faltantes

- `contract_type`: validado contra `VALID_CONTRACT_TYPES`.
- `organizationId`: resuelto desde header/query o primera org del usuario; no hay validación estricta de formato UUID en todos los puntos.
- Tamaño de body: Express por defecto limita; no hay límite explícito para PDF o datos de contrato.

### SQL injection

- Prisma usa queries parametrizadas; riesgo bajo.
- `$queryRawUnsafe` en bootstrap usa parámetros `$1`, `$2`; seguro si los valores son controlados.

### Fugas de datos

- `listContracts`: filtra por `userId`; correcto.
- Proyectos/workers/orders filtran por `organizationId`; correcto.
- `/legal/variables` sin auth: cualquier persona puede consultar variables de cualquier cláusula por código; impacto limitado pero recomendable proteger.

---

## 1️⃣1️⃣ Preparación para multi-tenant

### organizationId

- **Project:** Tiene `organizationId`; todas las consultas de proyectos filtran por organización.
- **Worker, Attendance, Payroll, MaterialOrder:** Filtran por proyecto que a su vez tiene `organizationId`.
- **Contract:** **No tiene `organizationId`**; solo `userId`. En multi-tenant no se puede aislar contratos por organización.
- **OrganizationUser:** Relación correcta; `attachOrganizationId` verifica membresía.

### Queries sin filtro por organización

- `Contract.findMany({ where: { userId } })`: Contratos asociados solo al usuario, no a la organización. Si un usuario pertenece a varias organizaciones, verá todos sus contratos sin distinción.
- El resto del CRM (projects, workers, etc.) filtra correctamente por `organizationId`.

### Recomendaciones

1. Añadir `organizationId` a `Contract` y propagarlo desde el contexto del usuario en la generación.
2. Asegurar que al listar contratos se filtre por `organizationId` cuando el usuario actúe en contexto de organización.
3. Revisar `UserPlan`: parece ser por usuario; evaluar si debe ser por organización en el futuro.

---

## 1️⃣2️⃣ Riesgos de escalabilidad

### Consultas N+1

- `getAvailableClauses` hace una query de clauses y luego `extractVariables` hace otra por cada conjunto de variables; el diseño actual evita N+1 al hacer `findMany` por variables únicas.
- `contractAssembler` obtiene clauses en una sola query y las procesa en memoria.
- Listado de proyectos/workers/orders: en general una query por recurso; sin includes profundos que generen N+1 evidentes.

### Operaciones costosas

- **Generación PDF:** Puppeteer lanza un proceso Chromium por petición; coste alto en CPU y memoria.
- **Bootstrap:** Ejecuta múltiples imports secuenciales al arranque; puede ralentizar el startup.
- **listContracts:** Sin paginación; con muchos contratos puede ser lento.

### Uso de memoria

- Puppeteer: cada instancia de browser consume mucha memoria; se cierra en `finally` pero puede haber picos.
- Sin streaming de PDF; el buffer completo se mantiene en memoria antes de enviarlo.
- En Render con instancia gratuita, los límites de memoria pueden ser restrictivos para Puppeteer.

---

## 1️⃣3️⃣ Bug crítico detectado: rutas CRM no montadas

### Problema

Las rutas de workers, orders, attendance y payroll **se importan en `app.ts` pero no se montan**:

- `projectWorkersRouter`, `projectOrdersRouter`, `projectAttendanceRouter`, `projectPayrollRouter`
- `workersRouter`, `ordersRouter`, `payrollRouter`

En `app.ts` solo aparece:

```ts
app.use('/projects', projectsRoutes);
```

`projectsRoutes` define únicamente `GET /`, `POST /`, `GET /:id`, `PATCH /:id`. No se usa `projectWorkersRouter` ni el resto.

### Impacto

- **GET /projects/:id/workers** → 404 (no montado)
- **POST /projects/:id/workers** → 404
- **GET /projects/:id/orders** → 404
- **POST /projects/:id/orders** → 404
- **GET /projects/:id/attendance** → 404
- **PUT /projects/:id/attendance** → 404
- **GET /projects/:id/payroll** → 404
- **POST /projects/:id/payroll/generate** → 404

### Nivel de riesgo

**Alto.** El frontend espera estos endpoints; el CRM de obras no funciona en la práctica para workers, orders, attendance y payroll.

### Solución recomendada

Montar las subrutas en `projectsRoutes` o en `app`:

```ts
// Ejemplo: en projects.routes.ts o app.ts
router.use('/:projectId/workers', projectWorkersRouter);
router.use('/:projectId/orders', projectOrdersRouter);
// etc.
```

O montar cada router en la ruta correcta en `app.ts`.

---

## Resumen de problemas por prioridad

### Alto

| # | Problema | Ubicación |
|---|----------|-----------|
| 1 | Rutas CRM (workers, orders, attendance, payroll) no montadas | app.ts |
| 2 | Contract sin organizationId; no multi-tenant | schema.prisma |
| 3 | GET /legal/variables sin autenticación | legal.routes.ts |

### Medio

| # | Problema | Ubicación |
|---|----------|-----------|
| 4 | GET /materials/search sin autenticación | materials.routes.ts |
| 5 | Ruta `DATA_DIR` frágil en bootstrap/seed | importSystemData.ts |
| 6 | PdfPath local puede no ser persistente en Render | contract.controller.ts |
| 7 | Puppeteer/Chrome puede fallar en entorno cloud | pdf.service.ts |
| 8 | Template path en producción (process.cwd + 'src/templates') | pdf.service.ts |

### Bajo

| # | Problema | Ubicación |
|---|----------|-----------|
| 9 | `signatureClause: any` | contractAssembler, quickContract |
| 10 | `as any` en importSystemData | importSystemData.ts |
| 11 | UserPlan, Project sin updatedAt | schema.prisma |
| 12 | Posible race en bootstrap con múltiples instancias | bootstrapSystem.ts |

---

## Próximos pasos recomendados

1. Montar las rutas CRM de workers, orders, attendance y payroll.
2. Añadir `organizationId` a Contract y ajustar la lógica de generación y listado.
3. Proteger `/legal/variables` con `authenticateUser`.
4. Proteger `/materials/search` o documentar por qué es público.
5. Usar variable de entorno `DATA_DIR` o path robusto para el seed.
6. Revisar la inclusión de `src/templates` en el artefacto de deploy de Render.
7. Valorar timeout explícito para Puppeteer `page.pdf()`.
8. Planificar persistencia de PDF (p. ej. Supabase Storage) en lugar de solo path local.

---

*Documento generado como parte de la auditoría pre-multiusuario. Solo diagnóstico; no se ha modificado código.*
