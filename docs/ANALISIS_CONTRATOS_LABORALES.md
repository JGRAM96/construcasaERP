# Análisis Técnico del Sistema de Generación de Contratos Laborales

**Documentación interna para desarrollo.** No omitir cambios que afecten flujos descritos.

---

## 1. Tipos de contrato

### Lista de 6 tipos laborales

| Nombre interno         | Descripción                     | Variables específicas           |
|------------------------|---------------------------------|----------------------------------|
| `laboral_indefinido`   | Relación por tiempo indefinido  | `nombre_empresa`, `nombre_trabajador`, `puesto`, `salario`, `fecha_inicio` |
| `laboral_capacitacion` | Período de capacitación inicial | + `duracion_capacitacion` (hardcoded: "3 meses") |
| `laboral_determinado`  | Tiempo determinado              | + `fecha_termino` (weekStart + 6 meses) |
| `laboral_prueba`       | Período de prueba               | + `duracion_prueba` (hardcoded: "30 días") |
| `laboral_temporada`    | Actividad estacional            | + `fecha_termino` |
| `laboral_obra`         | Por obra o servicio             | `LAB-VIG-003`, `LAB-OBD-001` |

### Diferencias entre tipos

1. **Cláusulas distintas**: cada tipo usa una plantilla diferente en `ContractTemplateLaboral` con `clauseCodes` distintos.
2. **Cláusula de vigencia**:
   - `laboral_indefinido` → `LAB-VIG-001`
   - `laboral_determinado` → `LAB-VIG-002`
   - `laboral_obra` → `LAB-VIG-003`, `LAB-OBD-001`
   - `laboral_temporada` → `LAB-VIG-004`, `LAB-TMP-001`
   - `laboral_capacitacion` → `LAB-VIG-006`, `LAB-CAP-001`
   - `laboral_prueba` → `LAB-VIG-005`, `LAB-PRU-001`
3. **Variables adicionales**:
   - `laboral_determinado` / `laboral_temporada`: `fecha_termino` (calculada)
   - `laboral_capacitacion`: `duracion_capacitacion`
   - `laboral_prueba`: `duracion_prueba`

### Plantillas

- Tabla: `ContractTemplateLaboral` (mapeada: `contract_templates_laboral`)
- Una fila por tipo con `contractType` + `clauseCodes` (array de códigos)
- Origen: CSV `data/contract_templates_laboral.csv` importado por `importLaborContracts.ts`
- Fallback: si no existe plantilla para un tipo laboral, se usa `laboral_indefinido`

---

## 2. Flujo de generación

### 2.1 Generación unitaria (POST /contracts/generate)

```
Frontend (formulario) 
  → POST /contracts/generate
  → Body: { contract_type, data: { nombre_empresa, nombre_trabajador, puesto, salario, fecha_inicio, ... } }
  → contract.controller.generateContract()
  → contractAssemblerService.assembleContract(contractType, data)
  → template.service.getTemplateByContractType(contractType)  → ContractTemplateLaboral
  → prisma.clause.findMany(where: clauseCode in template.clauseCodes)
  → replaceVariables() en cada clauseText
  → Secciones: DEC, OBJ, VIG, JOR, SAL, LUG, DIG, OBT, OBP, TER, FIR
  → pdfService.generateFromHtml(contractText)
  → contractTextToHtml() → Markdown (## títulos) a HTML
  → contractTemplate.html: {{CONTRACT_CONTENT}} ← bodyHtml
  → Puppeteer page.pdf()
  → Supabase storage upload
  → prisma.contract.create()
  → Response: PDF buffer
```

### 2.2 Generación masiva (POST /contracts/bulk)

```
Frontend (payroll grid, botón "Generar contratos")
  → Selección: trabajadores de UNA sola obra (validación)
  → POST /contracts/bulk
  → Body: { payrollId, workerIds: string[], contractType?: "laboral_indefinido" }
  → contract.controller.generateBulkContracts()
  → prisma.payroll.findFirst(where: id=payrollId, project.organizationId)
  → items con workerId in workerIds, include worker (name, position, weeklySalary, rfc, curp, nss)
  → Para cada item:
      buildVariableMap({ worker, project: { name }, custom: { nombre_empresa, nombre_trabajador, puesto, salario, fecha_inicio, ... } })
      contractAssemblerService.assembleContract(contractType, formData)
      contractTexts.push(contractText)
  → pdfService.generateBulkContractsFromTexts(contractTexts)
  → contractTextToHtml() por cada texto
  → join con <div class="page-break"></div>
  → contractTemplate.html: {{CONTRACT_CONTENT}} ← combinedContent
  → generatePdfFromHtml(fullHtml)
  → Response: PDF buffer (sin guardar en BD ni storage)
```

### 2.3 Datos de worker, proyecto y organización

| Dato        | Origen bulk                           | Origen unitario    |
|------------|----------------------------------------|--------------------|
| Worker     | `payroll.items[].worker` (por workerId)| `data` del body    |
| Proyecto   | `payroll.project.name`                | `data.nombre_empresa` |
| Organización | `req.organizationId`               | No se usa          |

---

## 3. Templates

### Ubicación de archivos

| Archivo                         | Ruta                                 | Uso                                    |
|---------------------------------|--------------------------------------|----------------------------------------|
| Contrato HTML                   | `backend/templates/contractTemplate.html` | Todas las plantillas (único HTML)      |
| Recibos nómina                  | `backend/templates/payroll_receipt.html`  | Solo recibos                           |

### Estructura de contractTemplate.html

```html
<!DOCTYPE html>
<html>
<head>
  <style>
    /* Tipografía Times New Roman, márgenes, títulos */
    .page-break { page-break-after: always; }
  </style>
</head>
<body>
  <h1>CONTRATO DE OBRA</h1>
  <div class="content">
    {{CONTRACT_CONTENT}}   <!-- ÚNICO placeholder de inyección -->
  </div>
  <div class="footer">Documento generado por...</div>
</body>
</html>
```

### Variables en cláusulas laborales

| Variable            | Origen                         | Ejemplo en cláusula              |
|---------------------|--------------------------------|----------------------------------|
| `{{nombre_empresa}}`| project.name / custom          | LAB-DEC-001, LAB-OBJ-001         |
| `{{nombre_trabajador}}` | worker.name / custom       | LAB-DEC-003, LAB-FIR-001         |
| `{{puesto}}`        | worker.position                | LAB-OBJ-001                      |
| `{{salario}}`       | worker.weeklySalary            | LAB-SAL-*                        |
| `{{fecha_inicio}}`  | payroll.weekStart              | LAB-VIG-*                        |
| `{{fecha_termino}}` | weekStart + 6 meses (tipos con vigencia) | LAB-VIG-002, etc. |
| `{{curp_trabajador}}` | worker.curp                  | LAB-DEC-003                      |
| `{{rfc_trabajador}}`  | worker.rfc                   | LAB-DEC-003                      |
| `{{nss_trabajador}}`  | worker.nss                   | LAB-DEC-003                      |
| `{{fecha_contrato}}`  | new Date() formateado         | LAB-FIR-001                       |
| `{{ciudad_contrato}}` | No inyectado actualmente      | LAB-FIR-001 → vacío               |

### Lógica dentro del template

- No hay condicionales HTML
- Toda la lógica está en el ensamblador y en la selección de cláusulas por tipo

---

## 4. Sistema de variables

### contractVariables.service.ts

| Función                  | Rol                                      |
|--------------------------|------------------------------------------|
| `parseTemplateVariables(template)` | Extrae `{{var}}` con regex `/\{\{(.*?)\}\}/g` |
| `buildVariableMap(options)`       | Construye mapa desde worker, project, organization, custom |
| `replaceVariables(template, map)`  | Sustituye `{{var}}`; ausente → `''`      |
| `processTemplate(template, options)` | buildVariableMap + replaceVariables   |

### Mapeo buildVariableMap

**Worker → variables:**

- `nombre`, `puesto`, `salario`, `rfc`, `curp`, `nss`
- `worker_nombre`, `worker_puesto`, `worker_salario`, `worker_rfc`, `worker_curp`, `worker_nss`

**Project → variables:**

- `nombre_obra`, `obra_nombre`, `proyecto_nombre`
- `client_name`, `nombre_cliente`
- `direccion_obra` (project.location)

**Organization → variables:**

- `nombre_empresa`, `organization_name`, `org_nombre`

**custom:** sobrescribe cualquier clave anterior.

### Variables faltantes

- Si una variable no está en el mapa → se reemplaza por `''`
- No hay validación previa de variables obligatorias en bulk

### Transformaciones de datos

- **fecha_contrato**: `formatContractDate(new Date())` → "7 de marzo de 2026"
- **fecha_inicio / fecha_termino**: `toISOString().slice(0, 10)` → "2026-03-07"
- **salario**: `String(worker.weeklySalary)` sin formato moneda
- No hay `numeroALetras` para salarios en contratos laborales (solo en quick-contract)

---

## 5. Generación masiva

### POST /contracts/bulk

**Request:**
```json
{
  "payrollId": "uuid",
  "workerIds": ["uuid1", "uuid2", ...],
  "contractType": "laboral_indefinido"  // opcional
}
```

### Procesamiento

1. Validar `organizationId`, `payrollId`, `workerIds`
2. Cargar `payroll` con `project` e `items` donde `workerId in workerIds`
3. Para cada `item` con `worker`:
   - `formData = buildVariableMap({ worker, project: { name }, custom })`
   - `assembleContract(contractType, formData)` → `contractText`
   - `contractTexts.push(contractText)`
4. `generateBulkContractsFromTexts(contractTexts)`:
   - `contractTextToHtml(text)` por cada contrato
   - `bodyParts.join('\n<div class="page-break"></div>\n')`
   - Inyectar en `contractTemplate.html`
   - `generatePdfFromHtml(fullHtml)` → Puppeteer/Playwright

### Paginación

- `<div class="page-break"></div>` entre contratos
- CSS: `.page-break { page-break-after: always; }`
- Un contrato por página en el PDF

---

## 6. Dependencias críticas

### No romper

| Componente                    | Función principal                     |
|-----------------------------|---------------------------------------|
| `ContractTemplateLaboral`   | Define qué cláusulas usa cada tipo    |
| `Clause.clauseText`         | Texto con `{{variables}}`             |
| `contractAssemblerService.assembleContract` | Orden, secciones, firmas     |
| `template.service.getTemplateByContractType` | Resolución de plantilla laboral |
| `pdfService.generateFromHtml` / `generateBulkContractsFromTexts` | Markdown → HTML → PDF |
| `contractTemplate.html`     | `{{CONTRACT_CONTENT}}`                |
| `SECTION_MAP` (assembler)    | Orden de secciones (DEC, OBJ, … FIR)  |
| `SIGNATURE_CLAUSE_CODES`     | `['LAB-FIRM-001','LAB-FIR-001']` colocadas al final |

### Funciones sensibles

- `replaceVariables`: cualquier typo en nombres de variables → vacío
- `getCategoryPrefix(clauseCode)`: primeras 2–3 letras → categoría (DEC, OBJ, FIR, etc.)
- `formatContractDate`: dependencia directa del idioma español

### Campos obligatorios (validación en controller)

- `laboral_indefinido`: `nombre_empresa`, `nombre_trabajador`, `puesto`, `salario`, `fecha_inicio`
- Otros tipos: ver `REQUIRED_FIELDS_BY_TYPE` en `contract.controller.ts`

---

## 7. Problemas actuales y limitaciones

### Variables no mapeadas

- Cláusulas usan `curp_trabajador`, `rfc_trabajador`, `nss_trabajador`, `domicilio_trabajador`
- `buildVariableMap` expone `curp`, `rfc`, `nss` (sin sufijo `_trabajador`)
- Resultado: `{{curp_trabajador}}` y similares quedan vacíos en LAB-DEC-003
- Fix sugerido: añadir en `buildVariableMap` o en `custom`:  
  `curp_trabajador`, `rfc_trabajador`, `nss_trabajador`, `domicilio_trabajador`

### Valores hardcodeados

- `duracion_capacitacion`: "3 meses"
- `duracion_prueba`: "30 días"
- `fecha_termino`: siempre `weekStart + 6 meses`
- `ciudad_contrato`: no se inyecta (sale vacío)

### Bloque de firmas de construcción

- `signatureBlock` en `contractAssembler.service.ts` usa `nombre_cliente` y `nombre_contratista`
- En laborales se usan `nombre_empresa` y `nombre_trabajador`
- Se añade siempre, lo que puede duplicar o mezclar firmas en laborales (LAB-FIR-001 ya tiene las firmas)

### No editable por usuario

- Contenido de cláusulas: solo vía BD / CSV
- Variables por tipo: definidas en código
- Duración prueba/capacitación: hardcodeada
- Ubicación de firma (`ciudad_contrato`): no configurable

### Bulk sin persistencia

- `POST /contracts/bulk` no crea registros en `Contract`
- No sube el PDF a Supabase storage
- No consume cupos de `planGuardContracts` de la misma forma que `/generate`

---

## 8. Recomendaciones técnicas

### Refactors sin romper compatibilidad

1. **Mapeo de variables laborales**

   Añadir en `buildVariableMap` o en el `custom` del bulk:

   ```ts
   map.curp_trabajador = get(worker.curp);
   map.rfc_trabajador = get(worker.rfc);
   map.nss_trabajador = get(worker.nss);
   map.domicilio_trabajador = get(worker.domicilio ?? '');
   ```

2. **Firma en contratos laborales**

   - No añadir el `signatureBlock` genérico cuando `contractType.startsWith('laboral_')`
   - O mapear `nombre_cliente` → `nombre_empresa`, `nombre_contratista` → `nombre_trabajador` solo para ese bloque

3. **`ciudad_contrato`**

   - Opción A: usar `project.location` o similar
   - Opción B: nuevo campo en Organization/Project
   - Opción C: valor por defecto legible ("No especificado" o ciudad por defecto)

### Mejoras incrementales

1. Hacer `duracion_capacitacion` y `duracion_prueba` configurables vía `custom` o parámetros de request
2. Añadir `salario_letras` para laborales (reutilizar lógica de quick-contract si existe)
3. Persistir contratos bulk (opcional): crear un `Contract` por worker o un registro consolidado
4. Endpoint para listar variables de una plantilla: `GET /contracts/variables?contractType=laboral_indefinido`
5. Validar variables requeridas antes de `assembleContract` en bulk

### Mantenimiento

- Mantener `contract_templates_laboral.csv` alineado con la lógica de tipos
- Conservar nombres de variables en cláusulas coherentes con `clause_variables_laboral.csv`
- Usar tests de regresión al cambiar `SECTION_MAP` o el orden de cláusulas

---

*Documento generado para uso interno. Actualizar al modificar el sistema de contratos laborales.*
