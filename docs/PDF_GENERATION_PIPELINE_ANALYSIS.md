# Análisis del Pipeline de Generación de PDF

**Fecha:** 7 de marzo de 2026  
**Objetivo:** Entender el flujo completo para migrar almacenamiento a Supabase Storage.  
**Solo análisis; no se ha modificado código.**

---

## PDF GENERATION FLOW

```
Request (POST /contracts/generate o POST /quick-contract/generate)
    │
    ├─► contractAssembler / quickContractService
    │       Ensambla contractText (contenido legal)
    │
    ├─► pdfService.generateFromHtml(contractText)
    │       ├─ Si USE_PLAYWRIGHT=true → pdfPlaywright.service
    │       └─ Si no → pdf.service (Puppeteer)
    │
    ├─► Carga template: templates/contractTemplate.html
    │       Reemplaza {{CONTRACT_CONTENT}} con HTML del contrato
    │
    ├─► Puppeteer/Playwright
    │       page.setContent(html) → page.pdf() → Buffer
    │
    ├─► Controller recibe pdfBuffer
    │       ├─ Escribe en disco: fs.writeFileSync(localPath, pdfBuffer)
    │       ├─ Guarda localPath en DB (Contract.pdfPath)
    │       └─ Envía pdfBuffer en respuesta HTTP (res.send(pdfBuffer))
    │
    └─► Cliente recibe PDF como blob → descarga
```

---

## FILES INVOLVED

### 1. pdf.service.ts
**Ubicación:** `backend/src/modules/pdf/services/pdf.service.ts`

| Aspecto | Detalle |
|---------|---------|
| **Motor** | Puppeteer (por defecto) |
| **HTML template** | `fs.readFileSync(path.join(TEMPLATES_DIR, "contractTemplate.html"))` |
| **TEMPLATES_DIR** | `process.env.TEMPLATES_DIR ?? path.join(process.cwd(), "templates")` |
| **Conversión** | `contractTextToHtml(text)` — convierte markdown básico (##, \n\n) a HTML |
| **Buffer** | `page.pdf()` devuelve `Buffer`; se retorna `Buffer.isBuffer(pdf) ? pdf : Buffer.from(pdf)` |
| **Escritura en disco** | **No.** Este servicio solo retorna el buffer |
| **Retorno** | `Promise<Buffer>` |

### 2. pdfPlaywright.service.ts
**Ubicación:** `backend/src/modules/pdf/services/pdfPlaywright.service.ts`

| Aspecto | Detalle |
|---------|---------|
| **Motor** | Playwright Chromium (si `USE_PLAYWRIGHT=true`) |
| **HTML template** | Idéntico a pdf.service |
| **TEMPLATES_DIR** | Mismo que pdf.service |
| **Buffer** | `page.pdf()` → `Buffer` |
| **Escritura en disco** | **No.** Solo retorna buffer |
| **Retorno** | `Promise<Buffer>` |

### 3. contract.controller.ts
**Ubicación:** `backend/src/modules/contracts/controllers/contract.controller.ts`

| Aspecto | Detalle |
|---------|---------|
| **Llamada PDF** | `const pdfBuffer = await pdfService.generateFromHtml(contractText)` |
| **Directorio local** | `GENERATED_DIR = process.env.GENERATED_DIR ?? path.join(process.cwd(), "generated")` |
| **Nombre archivo** | `${contractId}.pdf` (ej: `CO-2026-0001.pdf`) |
| **Ruta completa** | `path.join(GENERATED_DIR, localFilename)` |
| **Escritura** | `fs.mkdirSync(GENERATED_DIR, { recursive: true })` + `fs.writeFileSync(localPath, pdfBuffer)` |
| **DB** | `prisma.contract.create({ data: { ..., pdfPath: localPath } })` |
| **Respuesta HTTP** | `res.send(pdfBuffer)` — buffer directo |

### 4. quickContract.controller.ts
**Ubicación:** `backend/src/modules/quick-contract/controllers/quickContract.controller.ts`

| Aspecto | Detalle |
|---------|---------|
| **Llamada PDF** | `const pdfBuffer = await pdfService.generateFromHtml(contractText)` |
| **Directorio local** | Mismo `GENERATED_DIR` que contract.controller |
| **Nombre archivo** | `${contractId}.pdf` |
| **Escritura** | Idéntica |
| **DB** | `prisma.contract.create({ data: { ..., pdfPath: localPath } })` |
| **Respuesta HTTP** | `res.send(pdfBuffer)` |

---

## BUFFER OR FILE

| Etapa | Tipo | Ubicación |
|-------|------|-----------|
| pdf.service / pdfPlaywright | **Buffer** | En memoria |
| Controller (después de generateFromHtml) | **Buffer** | Variable `pdfBuffer` |
| Escritura en disco | **File** | `generated/{contractId}.pdf` |
| Respuesta al cliente | **Buffer** | `res.send(pdfBuffer)` |
| Base de datos | **Path (string)** | `Contract.pdfPath` = ruta local absoluta |

**Conclusión:** El buffer está disponible en memoria en ambos controllers **antes y después** de escribir en disco. Se puede enviar a Supabase Storage sin depender del archivo local.

---

## STORAGE LOCATION

| Concepto | Valor |
|----------|-------|
| **Directorio** | `process.env.GENERATED_DIR ?? path.join(process.cwd(), "generated")` |
| **Ejemplo local** | `C:\...\backend\generated\` |
| **Ejemplo Render** | `/opt/render/project/src/generated/` (o similar) |
| **Persistencia** | El disco en Render puede ser efímero; los PDFs locales pueden perderse |

---

## DB FIELD

| Campo | Modelo | Tipo | Uso actual |
|-------|--------|------|------------|
| **pdfPath** | Contract | `String?` (nullable) | Ruta local del archivo PDF |

**Esquema Prisma:**
```prisma
model Contract {
  ...
  pdfPath      String?  @map("pdf_path")
  ...
}
```

**Uso de pdfPath:**  
Actualmente **no se usa para descargas**. El frontend, al descargar un contrato existente, hace **POST /contracts/generate** de nuevo con el `formData` guardado y recibe el PDF re-generado. No existe un endpoint `GET /contracts/:id/download` que lea desde `pdfPath`.

---

## ¿YA EXPONE UN BUFFER PARA SUBIR A SUPABASE?

**Sí.** En ambos controllers:

```ts
const pdfBuffer = await pdfService.generateFromHtml(contractText);
// pdfBuffer está disponible aquí — se puede subir a Supabase Storage
fs.writeFileSync(localPath, pdfBuffer);  // opcional, puede eliminarse
```

El buffer está disponible **inmediatamente después** de `generateFromHtml()` y **antes** de cualquier escritura en disco. Se puede:

1. Subir `pdfBuffer` a Supabase Storage (bucket, path: `contracts/{contractId}.pdf`)
2. Obtener la URL pública o firmada
3. Guardar la URL en `Contract.pdfPath` en lugar de la ruta local
4. Opcional: dejar de escribir en disco o seguir haciéndolo como caché temporal

---

## RESUMEN PARA MIGRACIÓN A SUPABASE STORAGE

| Pregunta | Respuesta |
|----------|-----------|
| ¿Dónde está el buffer? | En `pdfBuffer` en ambos controllers tras `generateFromHtml()` |
| ¿Hay que cambiar la generación? | No. Los servicios PDF ya retornan `Buffer`. |
| ¿Hay que tocar pdf.service / pdfPlaywright? | No. Solo los controllers. |
| ¿Qué cambiar en controllers? | Tras obtener `pdfBuffer`: subir a Supabase, guardar URL en `pdfPath`, (opcional) dejar de escribir en disco. |
| ¿Qué cambiar en DB? | `pdfPath` pasará a almacenar URL (string) en lugar de ruta local. El schema ya admite `String?`. |
| ¿Frontend actual? | Re-genera el PDF en cada descarga; no usa `pdfPath`. Para optimizar, se podría añadir `GET /contracts/:id/download` que redirija a la URL de Supabase. |

---

## FLUJO PROPUESTO (MIGRACIÓN)

```
pdfBuffer = await pdfService.generateFromHtml(contractText)
    │
    ├─► supabase.storage.from('contracts').upload(`${contractId}.pdf`, pdfBuffer, { contentType: 'application/pdf' })
    │
    ├─► Obtener URL pública o firmada
    │
    ├─► prisma.contract.create({ data: { ..., pdfPath: storageUrl } })
    │
    ├─► res.send(pdfBuffer)  // respuesta al cliente sin cambios
    │
    └─► (Opcional) Eliminar fs.writeFileSync y fs.mkdirSync
```

---

*Documento generado como análisis pre-migración a Supabase Storage.*
