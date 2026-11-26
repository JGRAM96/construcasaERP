# Análisis: Uso de Supabase en el Backend

**Objetivo:** Verificar la configuración actual de Supabase para preparar la migración de PDFs a Supabase Storage.  
**Alcance:** backend únicamente.  
**Solo análisis; no se ha modificado código.**

---

## 1️⃣ Resultados de búsqueda por patrón

### SUPABASE_URL

| Archivo                     | Propósito                                                   |
|----------------------------|-------------------------------------------------------------|
| `backend/.env.example`     | Documentación de variables de entorno                       |
| `backend/src/core/auth/auth.middleware.ts` | Lectura de `process.env.SUPABASE_URL` para crear el cliente |

### SUPABASE_SERVICE_ROLE_KEY

| Archivo                     | Propósito                                                   |
|----------------------------|-------------------------------------------------------------|
| `backend/.env.example`     | Documentación de variables de entorno                       |
| `backend/src/core/auth/auth.middleware.ts` | Lectura de `process.env.SUPABASE_SERVICE_ROLE_KEY`          |

### createClient

| Archivo                     | Propósito                                                   |
|----------------------------|-------------------------------------------------------------|
| `backend/src/core/auth/auth.middleware.ts` | Inicialización del cliente Supabase (línea 12)              |

### @supabase/supabase-js

| Archivo                     | Propósito                                                   |
|----------------------------|-------------------------------------------------------------|
| `backend/package.json`     | Dependencia del proyecto                                   |
| `backend/src/core/auth/auth.middleware.ts` | `import { createClient } from '@supabase/supabase-js'`     |
| `backend/src/types/express.d.ts` | `import type { User } from '@supabase/supabase-js'` (tipos) |

### supabase.storage

| Archivo | Resultado |
|---------|-----------|
| `backend/src/**` | **0 coincidencias** — Storage no se usa en el código |
| `docs/PDF_GENERATION_PIPELINE_ANALYSIS.md` | Solo ejemplo de migración; no es código ejecutado |

---

## 2️⃣ Detalle por archivo

### `backend/src/core/auth/auth.middleware.ts`

| Aspecto              | Valor |
|----------------------|-------|
| **FILE**             | `src/core/auth/auth.middleware.ts` |
| **PURPOSE**           | Validar JWT del header Authorization y adjuntar `req.user` |
| **CLIENT INITIALIZATION** | `createClient(supabaseUrl, supabaseServiceKey)` a nivel de módulo |
| **ENV VARIABLES USED**| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` |
| **API USED**          | `supabase.auth.getUser(token)` |
| **EXPORT**            | No exporta el cliente; es interno del módulo |

```ts
const supabaseUrl = process.env.SUPABASE_URL ?? '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const supabase = createClient(supabaseUrl, supabaseServiceKey);
```

### `backend/.env.example`

| Variable                   | Uso                            |
|---------------------------|---------------------------------|
| `SUPABASE_URL`            | URL del proyecto Supabase      |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave de servicio (admin)     |

---

## 3️⃣ Respuestas directas

### ¿Existe un cliente Supabase reutilizable?

No. El único cliente Supabase está en `auth.middleware.ts`, se crea al cargar el módulo y no se exporta. Se usa únicamente para `supabase.auth.getUser(token)`.

### ¿La service role key está disponible en el backend?

Sí. Se usa en `auth.middleware.ts` vía `process.env.SUPABASE_SERVICE_ROLE_KEY`. La service role key da acceso total a Supabase (Auth, Storage, etc.) y es adecuada para subir PDFs desde el servidor.

### ¿Se usa Supabase Storage en algún sitio?

No. No hay ninguna llamada a `supabase.storage` en el backend. La dependencia `@supabase/supabase-js` incluye `@supabase/storage-js`, por lo que la API de Storage está disponible sin instalar nada nuevo.

---

## 4️⃣ Resumen consolidado

### SUPABASE CLIENT LOCATION

| Ubicación | Tipo        | Reutilizable | Uso actual          |
|----------|-------------|--------------|----------------------|
| `src/core/auth/auth.middleware.ts` | Privado (no exportado) | No | Solo Auth (`getUser`) |

### ENV VARIABLES USED

| Variable                  | Usada en           | Disponible para Storage |
|---------------------------|--------------------|-------------------------|
| `SUPABASE_URL`            | auth.middleware.ts | Sí (mismo proyecto)     |
| `SUPABASE_SERVICE_ROLE_KEY` | auth.middleware.ts | Sí (service role)       |

### STORAGE USAGE

| Estado  | Detalle                                          |
|---------|--------------------------------------------------|
| No usado | No hay referencias a `supabase.storage` en el backend |

### RECOMMENDED IMPLEMENTATION POINT

Para la migración de PDFs a Supabase Storage se recomienda:

1. **Crear un cliente Supabase centralizado**  
   - Archivo: `src/core/supabase/supabaseClient.ts` (o similar)  
   - Exportar el cliente creado con `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`  
   - Usarlo tanto en auth como en storage

2. **Crear un servicio de Storage**  
   - Archivo: `src/modules/storage/services/storage.service.ts` (o similar)  
   - Función `uploadContractPdf(contractId: string, buffer: Buffer): Promise<string>`  
   - Usar `supabase.storage.from('contracts').upload(...)`  
   - Retornar URL pública o de signed URL

3. **Integrar en los controllers**  
   - `contract.controller.ts`: tras `pdfService.generateFromHtml()`, subir a Storage y guardar la URL en `pdfPath`  
   - `quickContract.controller.ts`: misma lógica  
   - Opcional: dejar de escribir en disco local o mantenerlo como fallback

4. **Bucket en Supabase**  
   - Crear bucket `contracts` (o similar) en el proyecto Supabase  
   - Políticas: permitir upload desde backend con service role; acceso público o signed URL para descargas

---

*Documento de análisis; no se ha modificado código.*
