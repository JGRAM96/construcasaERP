# Auditoría del flujo de almacenamiento de contratos en Supabase Storage

**Fecha:** 17 de marzo de 2026  
**Objetivo:** Detectar por qué los PDFs no se guardan o no se pueden descargar.

---

## 1. RESUMEN EJECUTIVO

| Hallazgo | Severidad | Estado |
|----------|-----------|--------|
| Bucket "contracts" debe ser público para getPublicUrl | **CRÍTICO** | Verificar en Supabase |
| POST /contracts/bulk NO sube a Storage ni crea Contract | **ALTO** | Fix pendiente |
| Falta endpoint GET /contracts/:id/download como fallback | **MEDIO** | Recomendado |
| SUPABASE_URL o SERVICE_ROLE_KEY vacíos = upload silencioso falla | **ALTO** | Validar env |
| CORS en bucket puede bloquear fetch desde frontend | **MEDIO** | Verificar en Supabase |

---

## 2. BACKEND — GENERACIÓN Y SUBIDA

### 2.1 Flujos que SÍ suben a Storage

| Endpoint | Archivo | Bucket | Path | contentType |
|----------|---------|--------|------|-------------|
| POST /contracts/generate | contract.controller.ts:304-310 | `contracts` | `{orgId\|userId}/{contractId}.pdf` | `application/pdf` |
| POST /quick-contract/generate | quickContract.controller.ts:115-121 | `contracts` | `{orgId\|userId}/{contractId}.pdf` | `application/pdf` |

**Verificación:**
- ✅ Bucket name: `contracts`
- ✅ contentType: `application/pdf`
- ✅ Path: `organizationId ? \`${organizationId}/${contractId}.pdf\` : \`${userId}/${contractId}.pdf\``
- ✅ upsert: true
- ✅ Errores: se hace throw si uploadError; no hay errores silenciosos

### 2.2 Flujo que NO sube a Storage

| Endpoint | Archivo | Comportamiento |
|----------|---------|----------------|
| POST /contracts/bulk | contract.controller.ts:472-700 | Genera PDF, lo envía en la respuesta, **NO sube a Storage**, **NO crea registros Contract** |

**Impacto:** Los contratos generados en bulk no quedan guardados. No hay pdfPath. La descarga desde "Mis contratos" no los incluye porque nunca se crean en DB.

### 2.3 Otros usos del bucket "contracts"

| Módulo | Path | Uso |
|--------|------|-----|
| workers.controller | `{orgId}/workers/{workerId}/{docType}-{timestamp}.{ext}` | Documentos de trabajador (RFC, CURP, NSS) |
| orders.controller | `{orgId}/orders-invoices/{orderId}/{timestamp}.pdf` | Facturas de pedidos |
| estimations.controller | `{orgId}/estimations/{projectId}/{timestamp}.pdf` | PDFs de estimaciones |

Todos usan `contentType: 'application/pdf'` (o image/jpeg para fotos). Todos usan `getPublicUrl()` para obtener la URL guardada en DB.

---

## 3. BASE DE DATOS — pdfPath

| Modelo | Campo | Contenido |
|--------|-------|-----------|
| Contract | pdfPath | URL pública: `https://{project}.supabase.co/storage/v1/object/public/contracts/{path}` |

**listContracts** (contract.controller.ts:144-155) incluye `pdfPath: true` → ✅ se devuelve al frontend.

**GET /workers/:id/contracts** (workers.controller.ts:220-231) incluye `pdfPath: true` → ✅ se devuelve.

---

## 4. ENDPOINT DE DESCARGA

**No existe** `GET /contracts/:id/download`.

**Frontend actual:**
- **contracts/page.tsx:** Si `contract.pdfPath` existe → `fetch(contract.pdfPath)` directo a Supabase. Si no → POST /contracts/generate con formData (regenera).
- **workers/[id]/page.tsx:** Si `c.pdfPath` existe → `fetch(c.pdfPath)` directo. Si no → botón deshabilitado.

**Problema:** `fetch(contract.pdfPath)` falla si:
1. El bucket "contracts" es **privado** → getPublicUrl devuelve una URL que responde 403 al acceder sin auth.
2. **CORS** no permite el origen del frontend.
3. **SUPABASE_URL** incorrecta o bucket no existe.

---

## 5. ERRORES ENCONTRADOS

### E1. Bucket "contracts" debe ser público

**Descripción:** `getPublicUrl()` solo funciona con buckets públicos. Si el bucket es privado, la URL devuelve 403.

**Verificación en Supabase:**
1. Storage → Buckets → "contracts"
2. Configuración → "Public bucket" debe estar activado

**Fix:** En Supabase Dashboard: Storage → contracts → Edit → Enable "Public bucket".

---

### E2. POST /contracts/bulk no persiste

**Descripción:** generateBulkContracts genera el PDF y lo envía en la respuesta, pero no sube a Storage ni crea registros Contract.

**Fix mínimo:** Añadir subida a Storage y creación de Contract por cada trabajador (o al menos un registro por PDF bulk con path único). Requiere decisión de producto: ¿un Contract por trabajador o uno por PDF bulk?

---

### E3. Variables de entorno vacías

**Descripción:** Si `SUPABASE_URL` o `SUPABASE_SERVICE_ROLE_KEY` están vacíos, `createClient` devuelve un cliente que fallará en upload. El error se propaga correctamente (throw), pero en desarrollo es fácil tener .env incompleto.

**Fix:** Validar al inicio de app o en el primer upload:
```ts
if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  console.warn('[Supabase] SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY no configurados; Storage no funcionará');
}
```

---

### E4. Falta endpoint de descarga como proxy

**Descripción:** Si la URL pública falla (CORS, bucket privado), no hay alternativa. Un endpoint `GET /contracts/:id/download` que lea desde Storage y sirva el PDF (o redirija 302 a signed URL) daría un fallback.

**Fix recomendado:** Crear `GET /contracts/:id/download` que:
- Busque el Contract por id
- Si tiene pdfPath y es URL de Supabase → opción A: crear signed URL y redirigir 302; opción B: fetch desde backend y reenviar el buffer
- Si no tiene pdfPath → 404 o regenerar si hay formData

---

### E5. CORS en bucket

**Descripción:** Si el frontend está en `https://app.tuvia.com` y Supabase en `https://xxx.supabase.co`, el `fetch(contract.pdfPath)` es cross-origin. Supabase Storage suele permitir CORS por defecto para buckets públicos, pero si está restringido, fallará.

**Verificación:** En Supabase Dashboard → Storage → Configuration → CORS. Debe incluir el origen del frontend o `*`.

---

## 6. FIXES MÍNIMOS RECOMENDADOS

| Prioridad | Fix | Esfuerzo |
|-----------|-----|----------|
| 1 | Verificar en Supabase que el bucket "contracts" sea público | Manual |
| 2 | Validar SUPABASE_URL y SERVICE_ROLE_KEY al arranque (log warning si faltan) | Bajo |
| 3 | POST /contracts/bulk: subir PDF a Storage y crear Contract(s) en DB | Medio |
| 4 | GET /contracts/:id/download: proxy o signed URL para descarga cuando fetch directo falle | Medio |

---

## 7. CHECKLIST DE VERIFICACIÓN

- [ ] Bucket "contracts" existe en Supabase
- [ ] Bucket "contracts" está configurado como público
- [ ] CORS del bucket permite el origen del frontend
- [ ] SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY están configurados en producción
- [ ] listContracts devuelve pdfPath (✅ ya lo hace)
- [ ] Frontend usa pdfPath cuando existe (✅ ya lo hace en contracts y workers)
- [ ] POST /contracts/bulk persiste en Storage y DB (❌ pendiente)
