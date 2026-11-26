# Sistema de recibos de nómina (Payroll receipts)

**Alcance:** generación de PDFs de recibo por trabajador / bulk / todos; motor; persistencia; mejoras.  
**Código:** `backend/src/modules/payroll/services/payrollReceipt.service.ts`, `backend/src/modules/construction/payroll/payroll.controller.ts`, `backend/templates/payroll_receipt.html`.

---

## 1. Cómo se generan

1. **Plantilla:** `templates/payroll_receipt.html` leída desde disco (`TEMPLATES_DIR`).
2. **Variables:** `buildReceiptVars` calcula cadenas formateadas (moneda, fechas en español), filas HTML de percepciones/deducciones, folio interno `payrollId` + `itemId`, datos de trabajador (nombre, puesto, RFC/CURP/NSS).
3. **Sustitución:** `fillReceiptTemplate` reemplaza `{{clave}}` en el HTML (regex global por clave).
4. **PDF:** `pdfService.generatePdfFromHtml(html)` — **misma familia** que contratos HTML completos (Puppeteer/Playwright según `USE_PLAYWRIGHT`), **no** usa `generateFromHtml` markdown del contrato estándar.

### Funciones exportadas

| Función | Uso |
|---------|-----|
| `generatePayrollReceipt(payrollId, workerId, organizationId)` | Un recibo; primer ítem del trabajador en esa nómina. |
| `generatePayrollReceiptsPdf(payrollId, organizationId)` | Todos los ítems; compone HTML con estilos extraídos, recibos en rejilla 2 columnas, page breaks. |
| `generatePayrollReceiptsForItems(payrollId, payrollItemIds[], organizationId)` | Subconjunto de ítems (selección en UI). |

---

## 2. ¿Mismo motor PDF que contratos?

- **Misma infraestructura:** `pdf.service.generatePdfFromHtml` + plantilla HTML en filesystem.
- **Distinto flujo de contenido:** contratos usan `contractTemplate.html` + markdown; recibos son **HTML ya completo** por trabajador con placeholders `{{...}}`.
- **Coherencia:** ambos pueden usar Playwright si está activado el env.

---

## 3. Relación con `PayrollItem`

- Toda lectura pasa por `prisma.payroll` con `include.items` + `worker`.
- **Un recibo = un `PayrollItem`** (línea de nómina por trabajador en esa semana).
- Cálculos (días pagados, base, bono, descuentos, IMSS) replican reglas de negocio del dominio nómina (`getPaidDays`, etc.) — deben mantenerse alineados con `payroll.service` / frontend.

---

## 4. Almacenamiento

| Artefacto | Persistido |
|-----------|------------|
| PDF por trabajador/ítem | **Sí** — subida a Supabase Storage (`contracts` o `PAYROLL_RECEIPTS_BUCKET`), ruta `payroll-receipts/{organizationId}/{payrollId}/{receiptId}.pdf`. |
| Registro | **Sí** — modelo `PayrollReceipt` (`payroll_receipts`): `payrollId`, `payrollItemId`, `workerId`, `pdfPath`, `createdAt`. |
| PDF combinado (varios en un archivo) | Respuesta HTTP; además se genera y archiva **un PDF por ítem** en cada operación. |

**Historial:** `GET /payroll/:id/receipts/history` lista recibos archivados (más recientes primero). La UI del modal de recibos muestra enlaces de descarga desde `pdfPath`.

---

## 5. Endpoints HTTP (referencia)

| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/payroll/:id/receipt/:workerId` | PDF un trabajador. |
| `GET` | `/payroll/:id/receipts` | PDF todos los recibos de la nómina (+ persistencia por ítem). |
| `GET` | `/payroll/:id/receipts/history` | JSON con recibos archivados. |
| `POST` | `/payroll/:id/receipts/bulk` | Body `{ payrollItemIds: string[] }` — PDF combinado (+ persistencia por ítem). |

(Ver `payroll.routes.ts` para middlewares exactos: auth, org, permisos de nómina.)

---

## 6. Inconsistencias y riesgos

| Tema | Detalle |
|------|---------|
| **Doble fuente de verdad** | Fórmulas en `payrollReceipt.service` vs servicio principal de nómina — riesgo de divergencia si solo se actualiza uno. |
| **Versiones** | Cada generación añade filas nuevas; no se pisa el archivo anterior (UUID por recibo). |
| **Worker sin datos** | RFC/CURP/NSS muestran `N/A` en plantilla — aceptable pero documentar. |
| **Bulk HTML** | Maquetación manual (`chunk` de 2, floats en print) — sensible a cambios de CSS y tamaño de contenido. |

---

## 7. Oportunidades de mejora

1. ~~**Opcional:** subir PDF a storage y tabla~~ **Hecho:** `PayrollReceipt` + Storage.
2. **Tests** de integración con fixture de nómina mínima y snapshot de variables (no necesariamente del binario PDF).
3. **Unificar** cálculo de línea con una función compartida importada desde `payroll.service` o paquete `payroll-math`.
4. **Accesibilidad:** endpoint bulk alineado con permisos de solo lectura de nómina si el rol debe solo “ver recibos”.

---

*Auditoría basada en lectura de código; validar rutas tras cambios de refactor.*
