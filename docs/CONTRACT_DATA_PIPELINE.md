# Contract Data Pipeline

## Objetivo

Definir cómo los datos del trabajador alimentan la generación de contratos laborales, desde la creación del worker hasta la producción de PDFs para múltiples trabajadores.

---

## 1. Workflow

```
┌─────────────────┐     ┌─────────────────────┐     ┌──────────────────────┐
│ Worker created  │ ──► │ Documents stored     │ ──► │ Template selected     │
│ (name, puesto,  │     │ (NSS, RFC, CURP,     │     │ (laboral_indefinido   │
│  salary, org)   │     │  INE, contract)      │     │  laboral_determinado) │
└─────────────────┘     └─────────────────────┘     └──────────┬───────────┘
                                                               │
                                                               ▼
┌─────────────────────────────┐     ┌──────────────────────────────────────┐
│ Contracts generated for     │ ◄── │ Admin enters contract variables       │
│ multiple workers            │     │ (fecha_inicio, duración, overrides)    │
└─────────────────────────────┘     └──────────────────────────────────────┘
```

### Pasos detallados

| Paso | Acción | Resultado |
|------|--------|-----------|
| 1 | Worker creado en la organización | Registro en `workers` con name, position, weeklySalary, organizationId |
| 2 | Documentos del trabajador almacenados | `WorkerDocument` (rfc, curp, nss, ine) o campos legacy en Worker |
| 3 | Admin selecciona plantilla de contrato | `ContractTemplate` / `ContractTemplateLaboral` con clauseCodes |
| 4 | Admin introduce variables de contrato | Fechas, duraciones, montos adicionales, overrides |
| 5 | Sistema genera contratos para múltiples workers | Un PDF por worker con sus datos personales sustituidos |

---

## 2. Fuentes de datos

### 2.1 Worker

```
┌─────────────────────────────────────────┐
│ Worker                                  │
├─────────────────────────────────────────┤
│ id, organizationId, name, position,     │
│ weeklySalary, rfc?, curp?, nss?          │
│ ineUrl?, taxCertificateUrl?, photoUrl?  │
└─────────────────────────────────────────┘
```

**Uso en contratos laborales:**

| Campo Worker | Variable en plantilla | Ejemplo |
|--------------|------------------------|---------|
| `name` | `{{nombre_trabajador}}` | Nombre del empleado en cláusulas |
| `position` | `{{puesto}}` | Descripción del puesto |
| `weeklySalary` | `{{salario}}` | Monto semanal (formateado) |
| `rfc` | `{{worker.rfc}}` o `{{rfc}}` | Identificación fiscal |
| `curp` | `{{worker.curp}}` o `{{curp}}` | Identidad |
| `nss` | `{{worker.nss}}` o `{{nss}}` | Número IMSS |

### 2.2 WorkerDocuments

Cuando el modelo `WorkerDocument` está implementado (ver [WORKER_DOCUMENTS_SPEC](WORKER_DOCUMENTS_SPEC.md)):

```
┌─────────────────────────────────────────┐
│ WorkerDocument                           │
├─────────────────────────────────────────┤
│ workerId, documentType (nss|rfc|curp|    │
│ ine|contract), textValue, fileUrl         │
└─────────────────────────────────────────┘
```

**Mapeo documentType → variable:**

| documentType | Variable | Uso en contrato |
|--------------|----------|-----------------|
| rfc | `{{worker.rfc}}` | Identificación fiscal |
| curp | `{{worker.curp}}` | Identidad en cláusulas legales |
| nss | `{{worker.nss}}` | IMSS, cláusula de seguridad social |
| contract | — | Almacena PDF firmado post-firma |

Si `WorkerDocument` no existe, se usan los campos directos de `Worker` (rfc, curp, nss).

### 2.3 Organization

```
┌─────────────────────────────────────────┐
│ Organization                             │
├─────────────────────────────────────────┤
│ id, name, ownerId, planType              │
└─────────────────────────────────────────┘
```

**Uso en contratos laborales:**

| Campo Organization | Variable en plantilla | Ejemplo |
|--------------------|------------------------|---------|
| `name` | `{{nombre_empresa}}` | Razón social del empleador |

### 2.4 ContractTemplate / ContractTemplateLaboral

```
┌─────────────────────────────────────────┐
│ ContractTemplateLaboral                  │
├─────────────────────────────────────────┤
│ templateName, contractType, clauseCodes[]│
└─────────────────────────────────────────┘
```

- Define qué cláusulas incluir para cada tipo (laboral_indefinido, laboral_determinado, etc.).
- Cada cláusula tiene `clauseText` con placeholders `{{variable}}`.
- El ensamblador sustituye esas variables con los valores de `FormData`.

---

## 3. Uso de worker data en `contractAssembler.service.ts`

### 3.1 Flujo actual (FormData externo)

`contractAssembler.service.ts` recibe:

1. `contractType` — tipo de contrato (ej. `laboral_indefinido`).
2. `formData` — objeto clave-valor con las variables.
3. `options` — `selectedClauseCodes` (opcional).

El ensamblador **no consulta Worker ni WorkerDocuments**. Espera que el caller construya `formData` con todos los valores necesarios.

### 3.2 Flujo integrado (worker → FormData)

Para contratos laborales por worker, un servicio orquestador debe:

1. **Cargar worker + documentos:**

   ```typescript
   const worker = await prisma.worker.findUnique({
     where: { id: workerId },
     include: { documents: true } // si WorkerDocument existe
   });
   ```

2. **Construir mapa de variables desde Worker y WorkerDocuments:**

   ```typescript
   function workerToFormData(worker: Worker, docs?: WorkerDocument[]): FormData {
     const docMap = docs
       ? Object.fromEntries(
           docs.filter(d => d.textValue).map(d => [`worker.${d.documentType}`, d.textValue!])
         )
       : {};
     return {
       nombre_trabajador: worker.name,
       puesto: worker.position,
       salario: String(worker.weeklySalary),
       rfc: worker.rfc ?? docMap['worker.rfc'],
       curp: worker.curp ?? docMap['worker.curp'],
       nss: worker.nss ?? docMap['worker.nss'],
       ...docMap,
     };
   }
   ```

3. **Inyectar Organization como empleador:**

   ```typescript
   const org = await prisma.organization.findUnique({
     where: { id: worker.organizationId },
   });
   formData.nombre_empresa = org?.name ?? '';
   ```

4. **Combinar con variables del admin (override):**

   ```typescript
   const finalFormData = {
     ...workerToFormData(worker, worker.documents),
     nombre_empresa: org?.name,
     ...adminVariables, // fecha_inicio, fecha_termino, duracion_prueba, etc.
   };
   ```

5. **Llamar al ensamblador:**

   ```typescript
   const { contractText } = await contractAssemblerService.assembleContract(
     contractType,
     finalFormData,
     { selectedClauseCodes } // opcional
   );
   ```

### 3.3 Sustitución de variables en el ensamblador

El método `replaceVariables(template, formData)` reemplaza cada `{{variable}}` con `formData[variable]`:

```typescript
// contractAssembler.service.ts (simplificado)
function replaceVariables(template: string, formData: FormData): string {
  return template.replace(/\{\{(.*?)\}\}/g, (_, key) => {
    const k = key.trim(); // ej: "worker.rfc", "nombre_trabajador"
    const value = formData[k];
    return value !== undefined && value !== null ? String(value) : '';
  });
}
```

Por tanto, `formData` debe incluir tanto claves simples (`nombre_trabajador`) como prefijadas (`worker.rfc`) si las cláusulas las usan.

---

## 4. Generación masiva para múltiples workers

### 4.1 Orquestación

```
┌──────────────┐
│ workerIds[]  │ ──► Para cada workerId:
│ templateType │      1. Load Worker + WorkerDocuments + Organization
│ adminVars    │      2. Build FormData
└──────────────┘      3. assembleContract(contractType, formData)
                               4. pdfService.generateFromHtml(contractText)
                               5. Guardar/retornar PDF
```

### 4.2 Pseudocódigo

```typescript
async function generateContractsForWorkers(
  workerIds: string[],
  contractType: ContractType,
  adminVariables: Record<string, string>
): Promise<Array<{ workerId: string; contractText: string; pdfBuffer?: Buffer }>> {
  const results = [];

  for (const workerId of workerIds) {
    const worker = await prisma.worker.findUnique({
      where: { id: workerId },
      include: { documents: true },
    });
    if (!worker) continue;

    const org = await prisma.organization.findUnique({
      where: { id: worker.organizationId },
    });

    const formData = buildFormDataFromWorker(worker, org, adminVariables);
    const { contractText } = await contractAssemblerService.assembleContract(
      contractType,
      formData
    );

    const pdfBuffer = await pdfService.generateFromHtml(contractText);
    results.push({ workerId, contractText, pdfBuffer });
  }

  return results;
}
```

---

## 5. Arquitectura

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                         CONTRACT DATA PIPELINE                                   │
└─────────────────────────────────────────────────────────────────────────────────┘

  ┌─────────────┐     ┌──────────────────┐     ┌─────────────────────┐
  │   Worker    │     │  WorkerDocuments  │     │    Organization     │
  │ name, pos   │     │ rfc, curp, nss   │     │ name (empleador)    │
  │ salary      │     │ ine, contract     │     │                     │
  └──────┬──────┘     └────────┬──────────┘     └──────────┬──────────┘
         │                    │                          │
         │                    │                          │
         └────────────────────┼──────────────────────────┘
                              │
                              │  workerToFormData()
                              │  + org.nombre_empresa
                              │  + adminVariables
                              ▼
                    ┌─────────────────────┐
                    │     FormData        │
                    │ nombre_trabajador   │
                    │ puesto, salario     │
                    │ rfc, curp, nss      │
                    │ nombre_empresa      │
                    │ fecha_inicio, ...   │
                    └──────────┬──────────┘
                               │
                               │  assembleContract(contractType, formData)
                               ▼
  ┌──────────────────────────────────────────────────────────────────────────┐
  │  contractAssembler.service.ts                                              │
  │  ────────────────────────────────────────────────────────────────────────  │
  │  1. getTemplateByContractType(contractType) → ContractTemplateLaboral      │
  │  2. Fetch clauses by clauseCodes from template                             │
  │  3. replaceVariables(clauseText, formData) → texto con {{x}} sustituidos   │
  │  4. Concatenar cláusulas en orden legal                                    │
  │  5. Return contractText                                                    │
  └──────────────────────────────────────────────────────────────────────────┘
                               │
                               │  contractText
                               ▼
  ┌─────────────────────┐     ┌─────────────────────┐
  │   pdf.service       │ ──► │  PDF (Storage /      │
  │   generateFromHtml  │     │  download)           │
  └─────────────────────┘     └─────────────────────┘

  ┌──────────────────────────────────────────────────────────────────────────┐
  │  ContractTemplate / ContractTemplateLaboral                               │
  │  ──────────────────────────────────────────────────────────────────────  │
  │  Define clauseCodes[] usados por el ensamblador                           │
  │  Las cláusulas (Clause) contienen clauseText con {{variable}}             │
  └──────────────────────────────────────────────────────────────────────────┘
```

---

## 6. Resumen

| Componente | Rol en el pipeline |
|------------|--------------------|
| **Worker** | Proporciona name, position, weeklySalary; opcionalmente rfc, curp, nss (legacy) |
| **WorkerDocuments** | Proporciona rfc, curp, nss (textValue) cuando el modelo está implementado |
| **Organization** | Proporciona nombre_empresa (empleador) |
| **ContractTemplate** | Define qué cláusulas usar según tipo de contrato |
| **contractAssembler.service.ts** | Recibe FormData ya construido; reemplaza `{{variable}}` en cláusulas; no consulta BD de workers |

El ensamblador es **agnóstico al origen de los datos**. La orquestación (controller, servicio de batch) es responsable de:

1. Cargar Worker, WorkerDocuments y Organization.
2. Construir FormData a partir de esos datos y las variables del admin.
3. Invocar `assembleContract` y luego `pdfService.generateFromHtml` para cada worker.
