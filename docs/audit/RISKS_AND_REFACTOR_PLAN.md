# Riesgos del sistema de contratos y plan de refactor

Documento de trabajo para decisiones de arquitectura; alineado con el código auditado en `CONTRACT_SYSTEM_FULL.md` y `CONTRACT_TEMPLATES_SYSTEM.md`.

---

## 1. Riesgos actuales

| Riesgo | Severidad | Notas |
|--------|-----------|--------|
| **Doble motor PDF (Puppeteer / Playwright)** | Media | Divergencia de render, mantenimiento de dos stacks, distintos bugs por entorno. |
| **Lista `GET /contracts` por `userId` solo** | Media-Alta | Incoherente con modelo multi-org; riesgo de privacidad o soporte confuso. |
| **`organizationId` opcional en `Contract`** | Media | Contratos “huérfanos” de organización en edge cases. |
| **Variables: regex en cláusulas vs listas fijas en controlador** | Media | Desalineación entre preview y generate si cambian cláusulas sin actualizar listas. |
| **Secuencia `CO-YYYY-NNNN` no atómica global** | Baja-Media | Condición de carrera bajo carga extrema. |
| **Logs con PII en controlador de preview** | Media (compliance) | `console.log` de body en producción. |
| **Sin versionado de plantilla** | Baja | PDF histórico no reproduce exactamente si la cláusula en BD cambia después. |

---

## 2. Qué se rompería si añadimos “edición” de contrato ya generado

| Área | Impacto |
|------|---------|
| **Modelo actual** | No hay `status` ni `version`; editar implicaría nuevo registro o mutar `contractText` + invalidar `pdfPath`. |
| **Supabase** | Habría que **resubir** PDF o invalidar URL anterior; usuarios con enlaces guardados verían archivo viejo. |
| **Firma legal** | Edición post-firma puede invalidar validez — requiere flujo de producto (nuevo contrato vs addendum). |
| **API** | Hoy no existe `PATCH /contracts/:id`; habría que definir permisos (`contracts.canEdit` está en false en seed para todos los roles). |

**Mitigación:** tratar “edición” como **nueva generación** (`Contract` nuevo, vínculo opcional `replacesContractId` futuro) + regeneración PDF.

---

## 3. Qué se rompería si migramos a “Word templates” como fuente única

| Área | Impacto |
|------|---------|
| **Motor actual** | Pipeline centrado en HTML + headless browser; Word nativo requeriría conversión (LibreOffice, OnlyOffice, Microsoft Graph) — **nuevo servicio**. |
| **Variables** | Sistema `{{}}` hoy es coherente con HTML; Word merge fields son otro dialecto. |
| **Plantillas en BD** | `Clause` + `ContractTemplate` quedarían obsoletos o habría migración masiva de contenido. |
| **Preview** | Habría que definir preview PDF vs preview HTML. |
| **Coste** | Infraestructura adicional, colas de conversión, timeouts. |

**Enfoque seguro:** mantener HTML como **canónico**; Word solo como **import** (ya cercano a `templateUpload` DOCX→HTML).

---

## 4. Plan de refactor por fases (propuesta)

### Fase 0 — Higiene (bajo riesgo)

- Eliminar o guardar detrás de `DEBUG` los logs de preview/generate.
- Añadir test de contrato para un tipo laboral y uno de obra (snapshot de `contractText` sin PDF).
- Documentar variables por tipo en `/docs`.

### Fase 1 — Consistencia multi-tenant

- `GET /contracts`: filtrar por `organizationId` (y opcionalmente `userId`).
- Hacer `organizationId` requerido en `generate` cuando el usuario tiene org activa (o rechazar con 400).

### Fase 2 — PDF unificado

- Abstraer `PdfRenderer` con una implementación; tests de humo en CI con Playwright recomendado (más estable en Linux).

### Fase 3 — Plantillas

- Exportar lista de variables desde BD (tabla o JSON) en lugar de solo regex.
- Versionado opcional de `Clause` (`version`, `effectiveFrom`).

### Fase 4 — Producto “edición”

- Nuevo endpoint o flujo “regenerar desde `Contract` id” que clona `formData`, permite edición en UI y crea **nuevo** `Contract`.
- Opcional: subcarpeta en storage por `contractId` para historial de PDFs.

### Fase 5 — Recibos de nómina (paralelo)

- Tabla opcional de emisión de recibos + upload a storage si hay requisito legal de conservación.

---

## 5. Criterios de éxito

- Cero regresiones en `POST /contracts/generate` y `POST /contracts/bulk` (tests contractuales mínimos).
- Tiempos de generación PDF documentados y alertas si > N segundos.
- Lista de contratos alineada con expectativa de negocio por organización.

---

*Este plan es orientativo; priorizar según roadmap de producto y compliance.*
