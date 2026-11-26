# Auditoría de base de datos — Contratos y entorno relacionado

**Fuente:** `backend/prisma/schema.prisma` (lectura de auditoría).

---

## 1. Modelo `Contract`

```prisma
model Contract {
  id             String        @id @default(uuid())
  contractType   String        @map("contract_type")
  formData       Json          @map("form_data")
  pdfPath        String?       @map("pdf_path")
  userId         String?       @map("user_id")
  organizationId String?       @map("organization_id") @db.Uuid
  workerId       String?       @map("worker_id")
  projectId      String?       @map("project_id")
  createdAt      DateTime      @default(now()) @map("created_at")
  contractId     String        @unique @map("contract_id")
  contractText   String        @map("contract_text")
  user           User?         @relation(...)
  organization   Organization? @relation(...)
  worker         Worker?     @relation(..., onDelete: SetNull)
  project        Project?    @relation(..., onDelete: SetNull)
  @@map("contracts")
}
```

### Campos clave

| Campo | Observación |
|-------|-------------|
| `contractId` | Único legible (`CO-...`); distinto del `id` UUID. |
| `formData` | JSON arbitrario — sin esquema Prisma estricto → flexibilidad y riesgo de datos inconsistentes. |
| `contractText` | Texto largo; duplica lógicamente lo que ya está en cláusulas + variables; necesario para auditoría y re-render. |
| `pdfPath` | URL completa pública; acoplamiento a proveedor de storage. |

---

## 2. Relación con `Worker`

- `workerId` opcional, `onDelete: SetNull` — si se borra el trabajador, el registro de contrato permanece pero pierde vínculo.
- Un trabajador puede tener **múltiples** contratos (histórico por generaciones).

---

## 3. Relación con `Project`

- `projectId` opcional, `onDelete: SetNull`.
- Bulk desde nómina siempre asocia proyecto de la nómina.

---

## 4. Modelos de plantilla relacionados (no son `Contract`)

| Modelo | Propósito |
|--------|-----------|
| `ContractTemplate` | Obra/construcción: `clauseCodes[]` por `contractType`. |
| `ContractTemplateLaboral` | Laboral: misma idea. |
| `ContractTemplateCustom` | HTML + variables JSON por organización. |
| `Clause` | Textos legales reutilizables. |
| `ContractArchetype` / `ContractArchetypeLaboral` | Metadatos por arquetipo (legado / SAT). |

---

## 5. Tipos de contrato “actuales” (código + BD)

**Validados en API** (`contract.controller`):  
`precio_alzado`, `administracion`, `remodelacion`, `obra_parcial`, `servicios_tecnicos`,  
`laboral_indefinido`, `laboral_capacitacion`, `laboral_determinado`, `laboral_prueba`, `laboral_temporada`, `laboral_obra`.

Las filas en `ContractTemplate` / `ContractTemplateLaboral` deben existir para cada `contractType` usado; si falta, `assembleContract` falla en runtime.

**Caso especial:** en bulk con plantilla custom, `contractType` guardado puede ser `custom_template` (cadena usada en persistencia bulk).

---

## 6. Redundancias y campos “pesados”

| Tema | Riesgo |
|------|--------|
| `contractText` + `pdfPath` + `formData` | Triple almacenamiento del mismo hecho en distintas formas; útil para soporte pero coste de almacenamiento en escala. |
| `userId` + `organizationId` | Ambos opcionales en esquema; lógica de negocio debería garantizar org en multi-tenant. |
| Sin `updatedAt` | No hay trazabilidad de rectificaciones si se re-generara el mismo registro (hoy se crean filas nuevas). |

---

## 7. Escalabilidad

- **JSON `formData`:** consultas analíticas difíciles sin índices GIN o tablas normalizadas.
- **Texto largo `contractText`:** considerar almacenamiento externo (object storage del texto) si crece mucho.
- **Secuencia `contractId`:** implementación basada en `findMany` + max — bajo alta concurrencia puede colisionar; mitigación: transacción serializable o secuencia DB.

---

## 8. Subcontratos (contexto mínimo)

- `Subcontract` → `Project` (cascade delete).
- `SubcontractPayment` → subcontrato.
- **No** hay FK directa entre `Contract` (legal PDF) y `Subcontract` — son dominios distintos (“contrato legal laboral/prestación” vs “subcontrato de obra”).

---

*Revisar migraciones recientes si se añaden campos de firma electrónica o estado del contrato.*
