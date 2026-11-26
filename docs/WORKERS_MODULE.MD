# Workers Module

Documentación técnica basada en el análisis del código actual.

---

## 1. Estructura

### Modelos (Prisma)

```
Worker
  ├── organizationId (FK → Organization)
  ├── name, position, weeklySalary
  ├── rfc, curp, nss, ineUrl, taxCertificateUrl, photoUrl
  ├── active (default true)
  └── assignments (WorkerProject[])
  └── attendances (Attendance[])
  └── payrollItems (PayrollItem[])
  └── documents (WorkerDocument[])

WorkerProject
  ├── workerId (FK → Worker)
  ├── projectId (FK → Project)
  └── assignedAt
  @@unique([workerId, projectId])

WorkerDocument
  ├── workerId (FK → Worker)
  ├── documentType (nss | rfc | curp | ine | contract)
  ├── textValue, fileUrl
  └── @@unique([workerId, documentType])

Attendance
  ├── workerId (FK → Worker)
  ├── date (Date)
  └── present (boolean)
  @@unique([workerId, date])
```

### Relación con projects / organization

- **Worker** pertenece a una **organización** (`organizationId`).
- La asignación a proyectos es mediante **WorkerProject** (N:M).
- Un worker puede estar en varios proyectos.
- **Attendance** no tiene `projectId`; es por worker y fecha. La relación con proyecto es indirecta: solo se consideran workers asignados al proyecto.

---

## 2. Flujo

### Alta

1. Crear worker: `POST /projects/:projectId/workers` con `{ name, position, weeklySalary, ... }`
2. El servicio crea el worker en la org y lo asigna al proyecto en una transacción.

### Asignación

- Asignar existente: `POST /projects/:projectId/workers/:workerId`
- Desasignar: `DELETE /projects/:projectId/workers/:workerId`
- Listar disponibles: `GET /projects/:projectId/workers/available` (workers de la org no asignados al proyecto)

### Asistencia

- `GET /projects/:projectId/attendance?weekStart=YYYY-MM-DD` — workers asignados al proyecto con asistencia de la semana.
- `PUT /projects/:projectId/attendance` — guardar registros (solo para workers asignados al proyecto).

### Nómina

- La nómina se genera desde la asistencia: `getAttendanceForProject` → workers asignados al proyecto con sus días.
- `generatePayroll` usa esos registros para crear `Payroll` y `PayrollItem`.

---

## 3. Integración con payroll

```
getAttendanceForProject(projectId, organizationId, weekStart)
  → Workers con organizationId Y assignments.some.projectId
  → Para cada worker: días mon-sat según Attendance
  → records: [{ workerId, mon, tue, ..., sat }]

generatePayroll(projectId, organizationId, weekStart)
  → Llama getAttendanceForProject
  → Para cada record: calcula daysWorked, paidDays (regla 7º día), amount
  → Crea Payroll + PayrollItems
  → Crea FinancialMovement
```

Los workers que aparecen en la nómina son exactamente los que devuelve `getAttendanceForProject`, es decir, workers asignados al proyecto con asistencia registrada (o sin ella, con días en 0).

---

## 4. BUG: "Personal no aparece en listado pero sí en nómina"

### Análisis del código

**Listado de personal** (`GET /projects/:projectId/workers`):

```typescript
// workers.service.ts - listWorkersForProject
return prisma.worker.findMany({
  where: {
    organizationId,
    assignments: { some: { projectId } },
  },
  // ...
});
```

**Nómina** (vía `getAttendanceForProject`):

```typescript
// attendance.service.ts - getAttendanceForProject
const assignedWorkers = await prisma.worker.findMany({
  where: {
    organizationId,
    assignments: { some: { projectId } },
  },
  // ...
});
```

Ambos usan la misma condición: `organizationId` + `assignments.some.projectId`. La fuente de datos es la misma.

### Diagnóstico

Con el código actual, **no hay discrepancia lógica** entre listado y nómina: ambos filtran por workers asignados al proyecto en la organización.

Las causas más probables del bug son:

1. **Desasignación posterior:** El worker apareció en una nómina ya generada y luego fue desasignado del proyecto. Sigue en nóminas antiguas pero ya no en el listado actual.
2. **Múltiples organizaciones:** Si el usuario tiene varias organizaciones y el frontend no envía `X-Organization-Id`, el backend usa la primera. Si el proyecto pertenece a otra org, puede haber mezcla de contextos (listado vacío o datos incorrectos).
3. **Frontend sin organizationId:** La página de workers (`/projects/[id]/workers`) no pasa `organizationId` a `apiClient.get`. Si el usuario tiene varias orgs, el backend usa la primera membresía, que puede no coincidir con la org del proyecto que se está viendo.

### Causa más probable

**Falta de `X-Organization-Id` en peticiones cuando el usuario tiene varias organizaciones.** El layout y la navegación no ofrecen selector de organización. Si la primera org no es la del proyecto, `verifyProjectAccess` puede fallar o devolver datos de otra org.

---

## 5. Solución recomendada

### Corto plazo

1. **Enviar organizationId en todas las peticiones de proyecto:** Usar `useUserRole` para obtener `organizationId` y pasarlo en las opciones de `apiClient` en las páginas de proyecto (workers, orders, attendance, etc.).
2. **Selector de organización:** Si el usuario puede estar en varias orgs, añadir un selector en Topbar/Sidebar y enviar siempre `X-Organization-Id` según la org activa.

### Mediano plazo

1. **Inferir org desde el proyecto:** Al entrar a `/projects/[id]/workers`, hacer primero `GET /projects/:id` para obtener el proyecto y su `organizationId`, y usar ese valor en las peticiones subsiguientes.
2. **Validación en backend:** Si el proyecto no pertenece a la org del header, devolver 404 o 403 de forma explícita.

### Ejemplo de cambio en frontend

```typescript
// projects/[id]/workers/page.tsx
const { organizationId } = useUserRole();

const loadWorkers = async () => {
  const opts = organizationId ? { organizationId } : undefined;
  const data = await apiClient.get<{ workers: Worker[] }>(
    `/projects/${id}/workers`,
    opts
  );
  setWorkers(data.workers ?? []);
};
```

Comprobar que el layout o un provider establezca `organizationId` de forma consistente para toda la sesión de trabajo con un proyecto.
