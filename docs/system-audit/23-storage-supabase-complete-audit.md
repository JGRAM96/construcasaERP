# Auditoría completa — Storage (Supabase)

**Objetivo:** Documentar cómo se suben archivos, qué paths se usan, cómo funciona `POST /storage/signed-url`, qué hace el frontend y qué se persiste en BD.

**Alcance:** Código en `backend/src`, `frontend` relevante, `schema.prisma`. **Sin propuestas de solución.**

**Fecha:** abril 2026.

---

## 1. Flujo de upload (backend)

**No existe** `storage.service.ts` dedicado. Los uploads están repartidos en controladores/servicios que llaman **`supabase.storage.from(<bucket>).upload(path, buffer, …)`** y luego **`getPublicUrl(path)`** para obtener la URL pública guardada en BD.

**No hay uso de `createSignedUploadUrl`** en el repositorio (búsqueda sin resultados).

### 1.1 Contratos PDF (`contracts.service.ts`)

- **Bucket:** constante `contracts` (`CONTRACTS_BUCKET`).
- **Construcción del path:** `storagePath = \`${params.pathPrefix}/${params.fileName}\``.

```53:70:backend/src/modules/contracts/services/contracts.service.ts
export async function uploadContractPdfToStorage(
  params: UploadContractPdfParams
): Promise<UploadContractPdfResult> {
  const storagePath = `${params.pathPrefix}/${params.fileName}`;
  const { error } = await supabase.storage.from(CONTRACTS_BUCKET).upload(storagePath, params.pdfBuffer, {
    contentType: 'application/pdf',
    upsert: true,
  });
  // ...
  const { data: urlData } = supabase.storage.from(CONTRACTS_BUCKET).getPublicUrl(storagePath);
  return {
    publicUrl: urlData.publicUrl,
    storagePath,
  };
}
```

**Quién define `pathPrefix` / `fileName`:** solo **backend** en los llamadores.

Ejemplos reales de llamadas:

| Flujo | pathPrefix | fileName | ¿Incluye `organizationId`? |
|-------|------------|----------|----------------------------|
| Generación estándar (`contract.controller.ts`) | `organizationId` | `{contractId}.pdf` (ej. `CO-2026-0001.pdf`) | **Sí** — primer segmento del path es el UUID de org. |
| Contrato desde plantilla laboral (`contractFromTemplateGeneration.service.ts`) | `` `${organizationId}/${workerId}` `` | `{newContractId}.pdf` | **Sí** — `…/{orgId}/{workerId}/CO-….pdf`. |
| Quick contract (`quickContract.controller.ts`) | `` `${organizationId}/${contractId}.pdf` `` como **path único** (un solo segmento “carpeta” + archivo) | Incluido en `storagePath` | **Sí** — prefijo `organizationId/`. |

Ejemplo concreto de path completo (contrato estándar):

- **Bucket:** `contracts`
- **Path:** `{organizationId}/CO-2026-0001.pdf`  
  (UUID real de org + id legible de contrato.)

### 1.2 Recibos de nómina (`payrollReceipt.service.ts`)

```25:29:backend/src/modules/payroll/services/payrollReceipt.service.ts
const PAYROLL_RECEIPTS_BUCKET =
  process.env.PAYROLL_RECEIPTS_BUCKET ?? 'contracts';
const PAYROLL_RECEIPTS_PREFIX = 'payroll-receipts';
```

```465:479:backend/src/modules/payroll/services/payrollReceipt.service.ts
  const storagePath = `${PAYROLL_RECEIPTS_PREFIX}/${params.organizationId}/${params.payrollId}/${receiptId}.pdf`;
  const { error } = await supabase.storage
    .from(PAYROLL_RECEIPTS_BUCKET)
    .upload(storagePath, params.pdfBuffer, {
```

- **Bucket:** por defecto `contracts` (override `PAYROLL_RECEIPTS_BUCKET`).
- **Path:** `payroll-receipts/{organizationId}/{payrollId}/{receiptId}.pdf` — **`receiptId` = UUID**.
- **`organizationId`:** **Sí**, segundo segmento lógico tras el prefijo fijo.

### 1.3 Recibos de subcontrato (`subcontractReceipt.service.ts`)

- **Bucket:** `SUBCONTRACT_RECEIPTS_BUCKET` ?? `PAYROLL_RECEIPTS_BUCKET` ?? `contracts`.
- **Path:** `subcontract-receipts/{organizationId}/{projectId}/{paymentId}.pdf`
- **`organizationId`:** **Sí.**

### 1.4 Facturas de pedidos / comprobantes (`orders.controller.ts`, `supplierPayments.controller.ts`)

- **Bucket:** `contracts`.
- **Pedidos — factura PDF:**  
  `` `${organizationId}/orders-invoices/${orderId}/${Date.now()}.pdf` ``
- **Pagos a proveedores — comprobante:**  
  `` `${organizationId}/supplier-payment-receipts/${purchaseOrderId}/${Date.now()}.{ext}` ``
- **`organizationId`:** **Sí**, primer segmento.

### 1.5 Estimaciones (`estimations.controller.ts`)

- **Bucket:** `contracts`.
- **Path:** `` `${organizationId}/estimations/${projectId}/${Date.now()}.pdf` ``
- **`organizationId`:** **Sí.**

### 1.6 Documentos de trabajador y contratos firmados (`workers.service.ts`)

- **Bucket:** `contracts` (`WORKER_DOCS_BUCKET`).
- Documentos: prefijo tipo `` `${organizationId}/workers/${workerId}/…` `` (ver código de subida de archivos / contrato firmado).
- **`organizationId`:** **Sí.**

### 1.7 Resumen upload

| Pregunta | Respuesta |
|----------|-----------|
| ¿Quién construye el path? | **Backend** en todos los flujos revisados; el frontend envía típicamente **base64** o datos, no el path de Storage. |
| ¿Incluye `organizationId`? | **Sí** en los patrones listados (prefijo o segmento explícito). |
| Excepción conceptual | El aislamiento depende de políticas del bucket en Supabase; el código **asume** prefijo por org para organización lógica. |

---

## 2. Flujo de lectura — `POST /storage/signed-url`

### 2.1 Qué recibe el endpoint

```14:34:backend/src/modules/storage/storage.controller.ts
 * POST /storage/signed-url
 * Body: { url: string }
```

Es decir: **URL completa** del objeto en formato público de Supabase, **no** un path suelto ni `{ bucket, path }` por separado.

### 2.2 Cómo se parsea (código exacto)

La función `parseSupabasePublicStorageUrl` exige el patrón:

`/storage/v1/object/public/<bucket>/<path…>`

```31:71:backend/src/core/storage/storageSignedUrl.service.ts
export function parseSupabasePublicStorageUrl(
  fullUrl: string
): { bucket: string; path: string } | null {
  const base = process.env.SUPABASE_URL?.trim();
  // ...
  if (u.hostname !== expectedHost) {
    // rechaza host distinto al proyecto
    return null;
  }

  const m = u.pathname.match(/\/storage\/v1\/object\/public\/([^/]+)\/(.+)$/);
  if (!m) return null;

  const bucket = m[1];
  const path = m[2]
    .split('/')
    .map((seg) => {
      try {
        return decodeURIComponent(seg);
      } catch {
        return seg;
      }
    })
    .join('/');

  return { bucket, path };
}
```

Luego `createSignedUrlForPublicStorageUrl` llama a:

```102:104:backend/src/core/storage/storageSignedUrl.service.ts
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, expiresInSeconds);
```

### 2.3 Validaciones actuales

1. **Hostname:** debe coincidir con el de `SUPABASE_URL`.
2. **Formato:** debe poder parsearse como URL pública `/object/public/...`.
3. **Bucket:** debe estar en `STORAGE_ALLOWED_BUCKETS` (coma-separado) o, si no hay env, **solo** el bucket por defecto **`contracts`** (`allowedBuckets()`).

### 2.4 ¿Se valida `organizationId`?

**NO.** Ni el body ni el path se comparan con `req.organizationId`. El handler solo pasa `body.url` al servicio (`storage.controller.ts`).

La ruta está protegida por `authenticateUser` + `attachOrganizationId` (`storage.routes.ts`), pero **esa org no se usa** para autorizar el objeto solicitado.

---

## 3. Frontend

### 3.1 Upload de archivos

- No se encontró llamada directa del frontend a `supabase.storage` para uploads de dominio de negocio en los flujos típicos; el patrón es **leer archivo → base64 → POST al backend** (p. ej. facturas, estimaciones, plantillas DOCX, documentos de trabajador).
- **`organizationId` en requests:** se usa en headers vía `getApiOptions(organizationId)` / cliente API al llamar al backend; **no** se envía como segmento de path de Storage desde el cliente (el backend construye paths).

### 3.2 Lectura / URLs firmadas

`frontend/lib/storagePdfUrl.ts` y `SecureStoragePdfLink.tsx` hacen **POST `/storage/signed-url`** con **`{ url: u }`** donde `u` es la **URL completa** ya conocida (p. ej. guardada en BD o en props).

El frontend **guarda y manipula URLs completas** (strings), no paths relativos ni triples bucket/path.

---

## 4. Base de datos (schema)

Los campos relevantes guardan **URLs completas** (p. ej. cadena devuelta por `getPublicUrl`), **no** tipos separados bucket/path:

| Modelo / tabla (concepto) | Campo | Contenido típico |
|---------------------------|-------|-------------------|
| `Contract` | `pdfPath` | URL pública larga Supabase |
| `WorkerContract` | `pdfUrl`, `signedFileUrl` | URLs |
| `Estimation` | `pdfUrl` | URL |
| `SubcontractPayment` | `receiptPdfPath` | URL |
| `MaterialPurchase` | `invoiceUrl` | URL o null |
| `PayrollReceipt` | `pdfPath` | URL |
| `SupplierPayment` | `receiptUrl` | URL |
| `Worker` | `ineUrl`, etc. | URLs |
| `order_invoices` | `invoice_file_url` | URL |

**No** hay columnas dedicadas `bucket` o `storage_path` en el fragmento auditado del schema; la trazabilidad del objeto es la **URL completa**.

---

## 5. Riesgo

| Pregunta | Evaluación |
|----------|------------|
| ¿Acceso a archivos de otra organización vía API de firma? | Si un usuario autenticado obtiene la **URL pública completa** de otro tenant (fuga, historia, enumeración), **`POST /storage/signed-url` puede firmarla igual**, porque **no** comprueba que el prefijo del path coincida con su `organizationId`. |
| ¿Facilidad de adivinar paths? | Muchos paths incluyen **UUIDs** (`organizationId`, `receiptId`, `payrollId`, etc.) — **difícil de adivinar** en brute force amplio. Los IDs legibles (`CO-2026-0001`) están bajo carpeta `{organizationId}/`, también difícil sin conocer el UUID de la org. El riesgo principal es **filtración de URL** o **firma sin vínculo org**, no tanto enumeración casual. |
| Nivel de riesgo global | **Crítico** en el vector **firma sin validación de tenant**; **medio/bajo** para enumeración pura de paths si los UUID no se filtran. |

---

## 6. OUTPUT final — ejemplo real de bucket + path

**Formato de URL pública** (tras `getPublicUrl`):

`https://<ref>.supabase.co/storage/v1/object/public/<bucket>/<path>`

**Ejemplo coherente con el código de recibo de nómina:**

- **Bucket:** `contracts` (valor por defecto de `PAYROLL_RECEIPTS_BUCKET`).
- **Path completo:**  
  `payroll-receipts/{organizationId}/{payrollId}/{receiptId}.pdf`  
  con `{organizationId}`, `{payrollId}`, `{receiptId}` UUIDs reales.

**Ejemplo coherente con contrato estándar:**

- **Bucket:** `contracts`
- **Path:** `{organizationId}/CO-2026-0001.pdf`

---

## 7. Flujo completo (upload → guardado → acceso)

1. **Upload:** Handler backend construye `storagePath`, `upload` al bucket, `getPublicUrl(storagePath)` → `publicUrl`.
2. **Guardado:** Se persiste **`publicUrl`** (cadena completa) en el campo correspondiente (p. ej. `pdfPath`, `invoiceUrl`).
3. **Acceso en UI:** El frontend muestra/enlaza esa URL; si coincide el patrón Storage público, puede llamar a **`POST /storage/signed-url`** con esa URL para obtener una URL firmada temporal y abrir el PDF.

---

## 8. Confirmación: ¿aislamiento por `organizationId`?

**PARCIAL.**

- **Escritura (upload):** En los flujos auditados, los paths **incluyen** `organizationId` (y/o IDs acotados por servicios que ya verifican proyecto/org).
- **Lectura vía `POST /storage/signed-url`:** **No** hay comprobación de que el objeto pertenezca a la organización del usuario; solo hostname, formato y bucket permitido.

---

## Referencias de archivos clave

| Archivo | Rol |
|---------|-----|
| `backend/src/core/storage/storageSignedUrl.service.ts` | Parseo URL + `createSignedUrl` |
| `backend/src/modules/storage/storage.controller.ts` | Body `{ url }` |
| `backend/src/modules/contracts/services/contracts.service.ts` | Upload contratos |
| `backend/src/modules/payroll/services/payrollReceipt.service.ts` | Recibos nómina |
| `frontend/lib/storagePdfUrl.ts`, `SecureStoragePdfLink.tsx` | Cliente firma |
