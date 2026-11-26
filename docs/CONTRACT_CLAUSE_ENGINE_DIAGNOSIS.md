# Diagnóstico: Motor de cláusulas de contratos

**Problema:** Todos los tipos de contrato muestran "No hay cláusulas disponibles para ese tipo" / "No hay cláusulas disponibles para esta combinación". Antes funcionaba; dejó de hacerlo tras cambios recientes del CRM.

**Fecha del diagnóstico:** 7 de marzo de 2025

---

## 1. Resumen ejecutivo

**Causa raíz más probable:** Las tablas `clauses`, `contract_archetypes` y `contract_archetypes_laboral` están **vacías** tras un reset de schema de Prisma durante las migraciones del CRM. El seed se ejecuta pero no introduce datos porque la ruta al directorio `data/` es incorrecta en `importLegalData.ts`, y el seed no incluye la importación de contratos laborales.

---

## 2. Flujo del sistema de cláusulas

### 2.1 Frontend → API

| Componente | Valor |
|------------|-------|
| Endpoint | `GET /legal/options` |
| Query params | `contractType` (requerido), `clientType` (opcional) |
| Ruta montada en | `app.use('/legal', legalRoutes)` |
| Frontend caller | `contract-builder/page.tsx` línea 117: `apiClient.raw(\`/legal/options?${params}\`)` |

### 2.2 Valores de contractType usados por el frontend

**Contratos de obra (construction):**
- `precio_alzado`, `administracion`, `remodelacion`, `obra_parcial`, `servicios_tecnicos`

**Contratos laborales:**
- `laboral_indefinido`, `laboral_capacitacion`, `laboral_determinado`, `laboral_prueba`, `laboral_temporada`, `laboral_obra`

Estos valores coinciden con lo que espera el backend.

### 2.3 Backend: lógica de obtención de cláusulas

**Archivo:** `backend/src/modules/legal/services/legalEngine.service.ts` → `getAvailableClauses()`

1. **Paso 1 – Clausulas:** `prisma.clause.findMany({ where: { contractTypes: { has: contractType } } })`
   - Requiere que la columna `contract_types` (array) contenga el `contractType` solicitado.

2. **Paso 2 – Arquetipos:**
   - **Obra:** `ContractArchetype` (columnas `precio_alzado`, `administracion`, etc.). Solo se incluyen cláusulas con status OBL/REC/COND/OPC (no `—`).
   - **Laboral:** `ContractArchetypeLaboral` (clauseCode, contractType, status). Misma regla de status.

3. **Resultado:** Si el paso 1 devuelve 0 cláusulas, el endpoint devuelve `[]` y el frontend muestra el mensaje de “no hay cláusulas disponibles”.

---

## 3. Esquema de base de datos (relevante)

| Modelo | Campo clave | Relación |
|--------|-------------|----------|
| **Clause** | `contract_types String[]` | Clausulas filtradas por tipo de contrato |
| **ContractArchetype** | `clauseCode`, columnas por tipo obra | Status OBL/REC/COND/OPC por tipo de obra |
| **ContractArchetypeLaboral** | `clauseCode`, `contractType`, `status` | Status por tipo laboral |
| **ContractTemplate** | `contractType`, `clauseCodes` | Plantillas para obra |
| **ContractTemplateLaboral** | `contractType`, `clauseCodes` | Plantillas para laboral |

El esquema está correcto; el problema está en la ausencia de datos.

---

## 4. Origen de los datos

### 4.1 Migración que vacía la tabla clauses

**Archivo:** `backend/prisma/migrations/20260308120000_dynamic_clause_engine/migration.sql`

```sql
DROP TABLE IF EXISTS "clauses";
CREATE TABLE "clauses" (...);
```

Esa migración **elimina** la tabla `clauses` y la recrea vacía. El comentario indica: “los datos se repoblarán desde CSV”.

### 4.2 Reset de schema por migraciones CRM

En el historial del terminal se observa:

> √ We need to reset the "public" schema at "..."
> Do you want to continue? All data will be lost. ... **yes**

Un `prisma migrate reset` (o equivalente) borra todo el contenido de la base de datos y aplica las migraciones de nuevo. Las tablas quedan vacías. La repoblación depende del seed.

### 4.3 Dependencia del seed

El seed (`backend/prisma/seed.ts`) ejecuta:

1. `runImportLegalData()` → importa obra (clauses, archetypes, variables)
2. `seedTemplates()` → plantillas de contrato

**Importante:** El seed **no** ejecuta `importLaborContracts`; las cláusulas laborales deben cargarse con:

```bash
npm run import:labor
```

---

## 5. Problema de ruta en importLegalData

**Archivo:** `backend/scripts/importLegalData.ts` línea 19

```typescript
const DATA_DIR = path.join(__dirname, '..', 'data');
```

- `__dirname` en ejecución: `backend/scripts`
- Resultado: `backend/data/`

Los CSV están en la raíz del proyecto: `D:\gen-cont\data\` (mismo nivel que `backend/`).

`importLaborContracts.ts` usa la ruta correcta:

```typescript
const DATA_DIR = path.resolve(__dirname, "..", "..", "data");  // → project_root/data
```

**Consecuencia:** Con la ruta actual, `importLegalData` busca en `backend/data/`, que no existe. `clauses.csv`, `archetypes.csv`, etc. no se encuentran, se devuelve 0 importados y las tablas permanecen vacías.

---

## 6. Resumen de fallos

| # | Fallo | Impacto |
|---|-------|---------|
| 1 | Reset de schema en migraciones CRM | Borra todos los datos de `clauses`, `contract_archetypes`, etc. |
| 2 | Ruta incorrecta en `importLegalData` | Busca `backend/data/` en vez de `project_root/data/` → 0 cláusulas importadas |
| 3 | Laboral fuera del seed | `importLaborContracts` no se ejecuta en el seed → cláusulas laborales nunca se cargan |

---

## 7. Solución propuesta (sin implementar todavía)

### 7.1 Corregir ruta en importLegalData

En `backend/scripts/importLegalData.ts`:

```typescript
// Cambiar de:
const DATA_DIR = path.join(__dirname, '..', 'data');
// A:
const DATA_DIR = path.resolve(__dirname, '..', '..', 'data');
```

### 7.2 Ejecutar importación manualmente (arreglo inmediato)

```bash
cd backend
npx ts-node scripts/importLegalData.ts
npm run import:labor
```

### 7.3 Incluir laboral en el seed (opcional)

En `backend/prisma/seed.ts`, agregar:

```typescript
import { runImportLaborContracts } from '../scripts/importLaborContracts';

// Después de runImportLegalData:
await runImportLaborContracts();
```

### 7.4 Configurar seed de Prisma (si no está definido)

En `backend/package.json`:

```json
"prisma": {
  "seed": "ts-node prisma/seed.ts"
}
```

---

## 8. Comprobaciones recomendadas

1. Contar filas en `clauses`:
   ```sql
   SELECT COUNT(*) FROM clauses;
   ```
   Debería ser > 0 tras una importación correcta (cientos de filas para obra).

2. Comprobar que existen arquetipos:
   ```sql
   SELECT COUNT(*) FROM contract_archetypes;
   SELECT COUNT(*) FROM contract_archetypes_laboral;
   ```

3. Verificar que el seed encuentra los CSV:
   - Asegurarse de que existe `D:\gen-cont\data\clauses.csv` (o equivalente en producción).

---

## 9. Archivos revisados

| Archivo | Rol |
|---------|-----|
| `backend/src/modules/legal/controllers/legal.controller.ts` | Endpoint `/legal/options` |
| `backend/src/modules/legal/services/legalEngine.service.ts` | Lógica `getAvailableClauses` |
| `backend/src/modules/legal/routes/legal.routes.ts` | Rutas del módulo legal |
| `backend/scripts/importLegalData.ts` | Importación obra (ruta incorrecta) |
| `backend/scripts/importLaborContracts.ts` | Importación laboral |
| `backend/prisma/seed.ts` | Seed principal |
| `backend/prisma/schema.prisma` | Esquema |
| `frontend/app/(app)/contract-builder/page.tsx` | Llamada al API |
| `data/clauses.csv` | CSV obra |
| `data/clauses_laboral.csv` | CSV laboral |
| `data/archetypes.csv` | Arquetipos obra |
