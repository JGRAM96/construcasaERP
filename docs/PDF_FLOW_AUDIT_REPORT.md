# Auditoría del flujo de generación, almacenamiento y descarga de PDFs

**Fecha:** 18 de marzo de 2026  
**Objetivo:** Detectar causas de PDFs descargados desde historial corruptos o dañados

---

## Resumen ejecutivo

El sistema tiene **dos flujos principales** de PDF:

1. **Contratos (Mis contratos):** NO descarga desde Storage. **Regenera** el contrato en cada descarga usando `formData`. El `pdfPath` guardado en DB no se usa.
2. **Nóminas (recibos):** Regenera el PDF en cada request; no hay almacenamiento persistente.

La corrupción puede deberse a: (a) respuesta de error (JSON) descargada como PDF, (b) `formData`/`selected_clause_codes` incompletos en la regeneración, o (c) caché/problemática del Service Worker en casos edge.

---

## 1. Generación de PDF

### Archivos

- `backend/src/modules/pdf/services/pdf.service.ts`
- `backend/src/modules/pdf/services/pdfPlaywright.service.ts`

### Verificación

| Aspecto | Estado | Detalle |
|---------|--------|---------|
| Tipo de salida | ✅ Correcto | `page.pdf()` devuelve `Buffer \| Uint8Array`; se normaliza con `Buffer.isBuffer(pdf) ? pdf : Buffer.from(pdf)` |
| await | ✅ Correcto | Todas las llamadas async están con await |
| Conversión a texto | ✅ No hay | No se usa `toString()`, `toBase64()` ni encoding de texto |
| Puppeteer | ✅ | `page.pdf()` → Buffer |
| Playwright | ✅ | `page.pdf()` → Buffer (cuando USE_PLAYWRIGHT=true) |

**Conclusión:** La generación de PDF es correcta.

---

## 2. Subida a Supabase Storage

### Archivos

- `backend/src/modules/contracts/controllers/contract.controller.ts` (líneas 298–314)
- `backend/src/modules/quick-contract/controllers/quickContract.controller.ts` (líneas 114–130)
- `backend/src/modules/construction/estimations/estimations.controller.ts`
- `backend/src/modules/construction/workers/workers.controller.ts`
- `backend/src/modules/construction/material-orders/orders.controller.ts`

### Verificación (contratos)

| Aspecto | Estado | Detalle |
|---------|--------|---------|
| Body del upload | ✅ Buffer | `pdfBuffer` (Buffer) pasado directamente a `.upload()` |
| contentType | ✅ | `contentType: 'application/pdf'` |
| Encoding | ✅ | Sin conversión a base64; Buffer binario |
| upsert | ✅ | `upsert: true` en contratos |

Supabase Storage acepta Node.js `Buffer` y el uso es correcto.

---

## 3. Base de datos

### Campo `pdfPath`

| Modelo | Campo | Contenido |
|--------|-------|-----------|
| Contract | pdfPath | URL pública de Supabase, ej.: `https://xxx.supabase.co/storage/v1/object/public/contracts/{orgId}/{contractId}.pdf` |
| Estimation | pdfUrl | Igual, URL pública |

### Uso en la app

- **`listContracts`** no devuelve `pdfPath` (solo `contractId`, `contractType`, `formData`, `createdAt`).
- La descarga de contratos desde historial **no usa** `pdfPath`; siempre regenera con `formData`.

---

## 4. Descarga desde backend

### Endpoints que sirven PDF

| Endpoint | Método | Headers | Body |
|----------|--------|---------|------|
| POST /contracts/generate | POST | Content-Type: application/pdf, Content-Disposition: attachment | `res.send(pdfBuffer)` |
| POST /contracts/bulk | POST | Idem | `res.send(pdfBuffer)` |
| GET /payroll/:id/receipt/:workerId | GET | Content-Type: application/pdf, Content-Disposition: inline | `res.send(pdfBuffer)` |
| GET /payroll/:id/receipts | GET | Idem | `res.send(pdfBuffer)` |
| POST /payroll/:id/receipts/bulk | POST | Idem | `res.send(pdfBuffer)` |
| POST /quick-contract/generate | POST | Content-Type: application/pdf | `res.send(pdfBuffer)` |

### Verificación

| Aspecto | Estado |
|---------|--------|
| Content-Type | ✅ application/pdf |
| Content-Disposition | ✅ attachment o inline según el caso |
| Tipo de respuesta | ✅ `res.send(pdfBuffer)` — buffer binario |
| JSON alrededor | ✅ No se envuelve en JSON |
| express.json() | ✅ Solo parsea el body; no modifica la respuesta |

---

## 5. Frontend

### contracts/page.tsx — Descarga desde historial (Mis contratos)

| Aspecto | Estado | Detalle |
|---------|--------|---------|
| fetch | ✅ | `apiClient.raw()` devuelve `Response` sin parsear |
| response.blob() | ✅ | Usa `res.blob()` para binario |
| Tratamiento como texto | ❌ No | No usa `res.text()` ni `res.json()` para el PDF |

Problema crítico:

```typescript
// Líneas 52-58: SOLO se comprueba 403
if (res.status === 403) { ... return; }
const blob = await res.blob();  // Se ejecuta también con 400, 401, 404, 500
```

Con 400, 401, 404 o 500 el backend devuelve JSON, pero el frontend sigue haciendo `blob()` y lo descarga como PDF. El archivo resultante es JSON, no un PDF válido.

### ContractGenerationModal.tsx

- Comprueba `res.ok` antes de usar el blob.
- Usa `res.blob()` correctamente.

### PdfPreviewModal.tsx

- Comprueba `res.ok` antes de usar el blob.
- Usa `res.blob()` correctamente.

### contract-builder/page.tsx

- En el flujo principal se usa `res.ok`; en algunos casos podría no validarse bien.
- Usa `res.blob()` correctamente.

### apiClient.raw()

- Retorna `Response` sin parsear.
- No transforma la respuesta.

---

## 6. Service Worker (next-pwa)

### Configuración (next.config.ts)

```javascript
runtimeCaching: [
  { urlPattern: /^https?:\/\/.*\/payroll\/.*\/receipts/, handler: "NetworkOnly" },
  { urlPattern: /^https?:\/\/.*\/api\/.*/, handler: "NetworkOnly" },
  { urlPattern: /^https:\/\/.*\/api\.supabase\.co\/.*/, handler: "NetworkFirst" },
  { urlPattern: /^\/(dashboard|projects)(\/.*)?/, handler: "NetworkFirst", ... },
]
```

### Verificación

| Ruta | Handler | Aplica a PDF |
|------|---------|--------------|
| /payroll/.../receipts | NetworkOnly | ✅ Evita caché de recibos |
| /api/... | NetworkOnly | ⚠️ Backend real es externo (tuvia-api), no coincide con `/api/` |
| api.supabase.co | NetworkFirst | ✅ Estimar PDFs desde Supabase |
| /contracts/generate | — | ❌ No hay regla explícita; usa estrategia por defecto |

El backend está en `NEXT_PUBLIC_API_URL` (ej. `https://tuvia-api.onrender.com`), no en `/api/`. La regla `\/api\/` no se aplica a esos requests. La estrategia por defecto del SW puede cachear respuestas. Una respuesta de error cacheada podría volver a usarse como si fuera un PDF.

---

## 7. Comparación crítica: recién generado vs historial

| Fase | Recién generado | Desde historial |
|------|------------------|------------------|
| Contratos | POST /contracts/generate con form completo | POST /contracts/generate con formData de DB |
| Flujo | formData → assemblado → PDF → `res.send` | formData → assemblado → PDF → `res.send` |
| Diferencia | formData completo, posiblemente `selected_clause_codes` | formData puede venir incompleto; `selected_clause_codes` no se guarda |

Punto de fallo más probable: **regeneración desde formData incompleto** o **respuesta de error descargada como PDF**.

---

## 8. Errores encontrados (priorizados)

### Crítico 1: Descarga de respuestas de error como PDF (contratos)

**Archivo:** `frontend/app/(app)/contracts/page.tsx` (líneas 52–58)

**Problema:** Solo se comprueba `res.status === 403`. Con 400, 401, 404 o 500 se hace `res.blob()` y se descarga como PDF. El contenido es JSON de error.

**Propuesta:** Verificar `res.ok` antes de usar el blob; si no es ok, parsear el JSON de error y mostrarlo.

**Riesgo del cambio:** Bajo; se mejora el manejo de errores.

---

### Crítico 2: `selected_clause_codes` no se persiste ni se reenvía

**Archivos:**  
- `backend/src/modules/contracts/controllers/contract.controller.ts`  
- `frontend/app/(app)/contracts/page.tsx`

**Problema:**  
- En modo dinámico, el contrato se genera con `selected_clause_codes`.  
- `listContracts` solo devuelve `formData`; no incluye `selected_clause_codes`.  
- Al descargar desde historial solo se envía `contract_type` y `data` (formData).  
- La regeneración usa la plantilla por defecto, no las cláusulas originales.

**Propuesta:**  
- Añadir `selectedClauseCodes` al modelo/datos del contrato o incluirlo en lo que devuelve `listContracts`.  
- Al regenerar desde historial, enviar `selected_clause_codes` cuando exista.

**Riesgo:** Medio; implica cambio de schema/datos y flujo de contratos.

---

### Crítico 3: Service Worker sin regla explícita para /contracts/generate

**Archivo:** `frontend/next.config.ts`

**Problema:** No hay regla para `POST /contracts/generate` ni para el host del backend. La estrategia por defecto puede cachear respuestas y servir una respuesta anterior (incluido un error) como PDF.

**Propuesta:** Añadir una regla NetworkOnly para las rutas de generación de PDF, por ejemplo:

```javascript
{ urlPattern: /^https?:\/\/.*\/(contracts\/generate|contracts\/bulk|quick-contract\/generate)/, handler: "NetworkOnly" },
{ urlPattern: /^https?:\/\/.*\/payroll\/.*\/(receipt|receipts)/, handler: "NetworkOnly" },
```

**Riesgo:** Bajo.

---

### Advertencia 4: Contratos: no se usa pdfPath para descargar

**Archivos:**  
- `backend` — no hay endpoint `GET /contracts/:id/download`  
- `frontend` — no usa `pdfPath`

**Problema:** Se regenera siempre desde `formData`. Aumenta carga, tiempo de respuesta y posibilidad de diferencias respecto al contrato original.

**Propuesta:**  
- Incluir `pdfPath` en `listContracts`.  
- Crear `GET /contracts/:id/download` que redirija a la URL de Supabase o devuelva el PDF desde Storage.  
- En el frontend, priorizar descarga desde `pdfPath` si existe; en caso contrario, regenerar.

**Riesgo:** Medio; requiere nuevo endpoint y cambios en el flujo del frontend.

---

### Advertencia 5: Validación de blob antes de descargar

**Archivos:** `frontend/app/(app)/contracts/page.tsx`, `contract-builder/page.tsx`

**Problema:** No se comprueba que el blob tenga un tamaño mínimo o que los primeros bytes sean `%PDF`. Un error mal manejado podría generar un blob no-PDF.

**Propuesta:** Comprobar `blob.type === 'application/pdf'` o los magic bytes del PDF antes de crear el enlace de descarga.

**Riesgo:** Bajo.

---

## 9. Propuestas de solución (sin implementar)

### Solución 1 (prioridad alta): Validar respuesta en contracts/page.tsx

```typescript
// Después del fetch
if (!res.ok) {
  const err = await res.json().catch(() => ({}));
  setError((err as { message?: string }).message ?? `Error ${res.status}`);
  return;
}
const blob = await res.blob();
// Opcional: if (blob.type !== 'application/pdf') { setError('Respuesta no es PDF'); return; }
```

### Solución 2 (prioridad media): NetworkOnly para contratos y PDFs

En `next.config.ts`, ampliar las reglas de `runtimeCaching` para incluir las rutas de generación de contratos y PDF indicadas arriba.

### Solución 3 (prioridad media): Persistir y usar selected_clause_codes

- Añadir campo o estructura para guardar `selectedClauseCodes` por contrato.  
- Devolverlo en `listContracts`.  
- Enviarlo en la petición de regeneración cuando exista.

### Solución 4 (prioridad baja): Endpoint de descarga desde Storage

- `GET /contracts/:id/download`: si existe `pdfPath`, redirigir 302 a la URL de Supabase o servir el PDF desde Storage.  
- En el frontend, usar primero ese endpoint si hay `pdfPath`.

---

## 10. Flujo resumido

```
GENERACIÓN (OK):
  contractText → pdfService.generateFromHtml() → Buffer → res.send(pdfBuffer)

ALMACENAMIENTO (OK):
  pdfBuffer → supabase.storage.upload(path, buffer, { contentType: 'application/pdf' })
  pdfPath = getPublicUrl(path) → DB

DESCARGA HISTORIAL CONTRATOS (PROBLEMÁTICO):
  formData (de DB) → POST /contracts/generate
  → Si backend devuelve error (400, etc.): frontend hace blob() de JSON → "PDF corrupto"
  → Si formData incompleto o sin selected_clause_codes: contrato distinto al original

DESCARGA RECIBOS NÓMINA (REGENERACIÓN):
  GET /payroll/:id/receipts → genera PDF → res.send(buffer) → res.blob()
  NetworkOnly para /payroll/.../receipts → no debería cachear
```

---

## Conclusión

La corrupción más probable se debe a que, en la descarga desde historial de contratos, **respuestas de error (JSON) se descargan como PDF** por no comprobar `res.ok`. Además, la **regeneración sin `selected_clause_codes`** y un **Service Worker sin regla explícita para las rutas de PDF** pueden contribuir a comportamientos inesperados.  
La generación, el upload a Storage y la respuesta binaria del backend están correctos.
