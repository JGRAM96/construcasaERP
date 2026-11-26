# Constructor de Contratos de Obra México

MVP micro-SaaS para generar contratos de construcción en México en menos de 60 segundos mediante un formulario guiado.

## Stack tecnológico

- **Backend:** Node.js, Express, TypeScript
- **Base de datos:** PostgreSQL, Prisma ORM
- **PDF:** Puppeteer (HTML → PDF)
- **IA:** OpenAI API (solo para mejora de redacción)

## Estructura del proyecto

```
backend/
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
├── package.json
└── tsconfig.json
```

## Tipos de contrato

- `precio_alzado` - Contrato a precio fijo
- `administracion` - Contrato de administración de obra
- `remodelacion` - Contrato de remodelación

## Configuración

1. Copiar `.env.example` a `.env`
2. Configurar `DATABASE_URL` (PostgreSQL)
3. Opcional: `OPENAI_API_KEY` para mejora de redacción con IA

```bash
cp .env.example .env
```

## Instalación

```bash
npm install
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
```

## Ejecución

```bash
# Desarrollo
npm run dev

# Producción
npm run build
npm start
```

## API

### POST /contracts/generate

Genera un contrato en PDF.

**Request:**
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

**Response:** Archivo PDF descargable

### GET /health

Health check del servicio.
