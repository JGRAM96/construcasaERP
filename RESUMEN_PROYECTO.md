# Resumen del Proyecto: Constructor de Contratos de Obra México

**Documento para contexto de ChatGPT** – Resumen de prompts, cambios técnicos, errores resueltos y todo lo generado.

---

## 1. CONTEXTO INICIAL

### MVP Micro-SaaS
- **Nombre:** Constructor de Contratos de Obra México
- **Objetivo:** Generar contratos de construcción para México en menos de 60 segundos mediante un formulario guiado
- **Funcionamiento:** Se ensamblan cláusulas legales desde una biblioteca modular y se genera un documento PDF final
- **Uso de IA:** Solo para mejorar redacción, NO para generar cláusulas legales

### Stack tecnológico
| Capa | Tecnología |
|------|------------|
| Backend | Node.js, Express, TypeScript |
| Base de datos | PostgreSQL, Prisma ORM |
| PDF | Puppeteer (HTML → PDF) |
| IA | OpenAI API (solo mejora de redacción) |

---

## 2. PROMPTS EJECUTADOS Y RESPUESTAS

### Prompt 1: Creación del backend completo
**Instrucción:** Crear estructura del proyecto, Express, API, servicios (clause, contractAssembler, ai, pdf), schema Prisma (users, contracts, clauses), template HTML, seed de cláusulas.

**Acciones realizadas:**
- Creación de `package.json` con dependencias
- `tsconfig.json` con target ES2020
- Schema Prisma en `prisma/schema.prisma`
- Servicios: `clause.service.ts`, `contractAssembler.service.ts`, `ai.service.ts`, `pdf.service.ts`
- Controller: `contract.controller.ts`
- Rutas: `contract.routes.ts`
- `app.ts` como punto de entrada
- Template: `contractTemplate.html`
- Seed: `prisma/seed.ts` con cláusulas para precio_alzado, administracion, remodelacion
- `.env.example`, `.gitignore`, `README.md`

### Prompt 2: Mover proyecto a D:\gen-cont
**Instrucción:** Mover todo lo generado a la carpeta `D:\gen-cont`.

**Acciones realizadas:**
- Copia de `C:\Users\Jgram\backend` a `D:\gen-cont`
- Eliminación de carpetas duplicadas (src/src, prisma/prisma)
- Eliminación del proyecto original en `C:\Users\Jgram\backend`

### Prompt 3: Implementar Contract Assembler Engine
**Instrucción:** Crear `contractAssembler.service.ts` que:
1. Reciba contract_type y form data
2. Obtenga cláusulas con Prisma
3. Ordene por clause_order
4. Reemplace variables {{variable}} con valores del formulario
5. Concatene cláusulas en texto final

**Acciones realizadas:**
- Refactor para usar Prisma directamente en el assembler (sin depender de clause.service para el fetch)
- Función `replaceVariables()` con regex `/\{\{(\w+)\}\}/g`
- Formato de salida: `## Título\n\nContenido` (convertible a HTML)

### Prompt 4: Implementar PDF con Puppeteer
**Instrucción:** Crear `generateContractPDF(contractText)` que:
1. Cargue plantilla HTML
2. Inyecte contractText
3. Renderice con Puppeteer
4. Exporte PDF
5. Retorne buffer

**Estilos requeridos:** Times New Roman, márgenes 2.5cm, line-height 1.5.

**Acciones realizadas:**
- Función `generateContractPDF(contractText)` en `pdf.service.ts`
- Conversión de markdown básico (`##`) a HTML (`<h2>`)
- Actualización del template con Times New Roman, padding 2.5cm, line-height 1.5
- Márgenes en `page.pdf()`: 2.5cm en todos los lados

---

## 3. ESTRUCTURA FINAL DEL PROYECTO

```
D:\gen-cont\
├── prisma/
│   ├── schema.prisma
│   └── seed.ts
├── src/
│   ├── controllers/
│   │   └── contract.controller.ts
│   ├── routes/
│   │   └── contract.routes.ts
│   ├── services/
│   │   ├── clause.service.ts
│   │   ├── contractAssembler.service.ts
│   │   ├── ai.service.ts
│   │   └── pdf.service.ts
│   ├── lib/
│   │   └── prisma.ts
│   ├── templates/
│   │   └── contractTemplate.html
│   └── app.ts
├── dist/                 (compilado)
├── node_modules/
├── package.json
├── tsconfig.json
├── .env.example
├── .gitignore
└── README.md
```

---

## 4. RUTAS DE LA API

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/health` | Health check |
| POST | `/contracts/generate` | Genera contrato en PDF |

### POST /contracts/generate

**Request body:**
```json
{
  "contract_type": "precio_alzado",
  "data": {
    "nombre_cliente": "Juan Perez",
    "nombre_contratista": "Constructora ABC",
    "direccion_obra": "León, Guanajuato",
    "monto_contrato": "850000",
    "fecha_inicio": "2026-04-01",
    "fecha_termino": "2026-10-01"
  }
}
```

**Response:** Archivo PDF (Content-Type: application/pdf)

**Validaciones:**
- `contract_type` debe ser: `precio_alzado`, `administracion` o `remodelacion`
- Campos obligatorios en `data`: nombre_cliente, nombre_contratista, direccion_obra, monto_contrato, fecha_inicio, fecha_termino

---

## 5. SCHEMA PRISMA (Base de datos)

### Modelos

**User**
- id, email (unique), name, createdAt, updatedAt
- Relación: contracts[]

**Contract**
- id, contractType, formData (JSON), pdfPath, userId, createdAt
- Relación: user (opcional)

**Clause**
- id, clauseCode (unique), contractType, clauseOrder, clauseTitle, clauseTemplate, createdAt, updatedAt
- Índice: [contractType, clauseOrder]

### Variables en plantillas de cláusulas
- `{{nombre_cliente}}`
- `{{nombre_contratista}}`
- `{{direccion_obra}}`
- `{{monto_contrato}}`
- `{{fecha_inicio}}`
- `{{fecha_termino}}`

---

## 6. SERVICIOS Y FLUJO

### clause.service.ts
- `getClausesByContractType(contractType)` → cláusulas ordenadas por clause_order
- `hasClausesForType(contractType)` → boolean
- Usa Prisma para consultar la tabla `clauses`

### contractAssembler.service.ts
- `assembleContract(contractType, formData)` → string (texto del contrato)
- Usa Prisma directamente: `prisma.clause.findMany({ where: { contractType }, orderBy: { clauseOrder: 'asc' } })`
- Reemplaza `{{variable}}` con valores de formData
- Formato salida: `## Título\n\nContenido` por cada cláusula

### pdf.service.ts
- `generateContractPDF(contractText)` → Buffer
- Carga `contractTemplate.html`
- Convierte `## X` → `<h2>X</h2>`, párrafos, saltos de línea
- Puppeteer: setContent → pdf() → Buffer
- Alias: `generateFromHtml` (usado por el controller)

### ai.service.ts
- `improveWording(text)` → string
- Usa OpenAI (gpt-4o-mini) para mejorar redacción
- No se usa en el flujo actual del MVP (preparado para uso futuro)

---

## 7. ERRORES ENCONTRADOS Y SOLUCIONES

| Error | Causa | Solución |
|-------|-------|----------|
| `File 'prisma/seed.ts' is not under 'rootDir' 'src'` | tsconfig incluía prisma/seed.ts pero rootDir era src | Eliminar prisma/seed.ts del `include` en tsconfig.json |
| `Argument of type 'string' is not assignable to parameter of type 'ContractType'` | contract_type del body es string | Cast: `contract_type as ContractType` tras validación |
| Exportaciones duplicadas en pdf.service y contractAssembler | Múltiples `export const` del mismo objeto | Dejar una sola exportación del objeto de servicio |
| Rutas de templates en build | `__dirname` en dist apunta a dist/ | Usar `process.cwd()` + `src/templates` |

---

## 8. COMANDOS Y CONFIGURACIÓN

### Scripts package.json
- `npm run dev` → ts-node-dev, hot reload
- `npm run build` → tsc
- `npm run start` → node dist/app.js
- `npm run prisma:generate` → prisma generate
- `npm run prisma:migrate` → prisma migrate dev
- `npm run prisma:seed` → ts-node prisma/seed.ts
- `npm run prisma:studio` → Prisma Studio

### Variables de entorno (.env)
- `DATABASE_URL` → PostgreSQL connection string
- `OPENAI_API_KEY` → (opcional) para ai.service
- `PORT` → default 3000

---

## 9. TIPOS DE CONTRATO SOPORTADOS

- `precio_alzado`
- `administracion`
- `remodelacion`

Cada tipo tiene 3 cláusulas en el seed (PA-001/002/003, AD-001/002/003, RE-001/002/003).

---

## 10. FLUJO COMPLETO DE GENERACIÓN

1. Cliente envía POST `/contracts/generate` con contract_type y data
2. Controller valida tipo y campos requeridos
3. contractAssembler.assembleContract() obtiene cláusulas, reemplaza variables, concatena
4. pdfService.generateContractPDF() convierte texto a HTML, inyecta en template, genera PDF con Puppeteer
5. Se crea registro en tabla contracts (formData, contractType)
6. Se devuelve el PDF como respuesta con headers Content-Type y Content-Disposition

---

---

## 11. FRONTEND (Next.js + Tailwind)

**Ubicación:** `D:\gen-cont\frontend\`

### Stack
- Next.js 15 (App Router)
- TypeScript
- TailwindCSS

### Página principal (`/app/page.tsx`)
- Formulario con: contract_type (select), nombre_cliente, nombre_contratista, direccion_obra, monto_contrato, fecha_inicio, fecha_termino
- Botón "Generar contrato" → POST a `http://localhost:3000/contracts/generate`
- Descarga automática del PDF con `response.blob()`
- UI centrada, card layout, estilo profesional

### Comandos
- `cd frontend && npm run dev` → http://localhost:3001 (Next.js)
- Backend debe estar en http://localhost:3000

---

*Documento generado para transferencia de contexto a ChatGPT. Proyecto ubicado en D:\gen-cont.*
