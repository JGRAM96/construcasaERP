# Sistema de Catálogo de Materiales

Este documento describe cómo se utiliza `materials.csv` como catálogo para autocompletado en pedidos de materiales.

---

## 1. Archivo fuente: `materials.csv`

**Ubicación:** `data/materials.csv`

### Columnas requeridas

| Columna        | Descripción                          | Mapeo en import   |
|----------------|--------------------------------------|-------------------|
| `material_name`| Nombre del material                  | → `name` (BD)     |
| `unit`         | Unidad de medida (bulto, kg, viaje…) | → `unit` (BD)     |

### Mapeos admitidos por el import

El script de importación acepta varios alias de columnas para flexibilidad:

| Si el CSV tiene | Se mapea a |
|-----------------|------------|
| `material_name` o `nombre` o `name` | `name` |
| `unit` o `unidad`                  | `unit` |

Las columnas adicionales (ej. `clave`, `categoria`) se ignoran en el import actual.

### Ejemplo de CSV

```csv
material_name,unit
Cemento gris 25kg,bulto
Varilla 3/8" 12m,pieza
Arena viaje 7 m³,viaje
```

---

## 2. Proceso de carga del CSV

### Flujo de importación

```
data/materials.csv
        │
        ▼
  readCsv<Record<string,string>>
        │
        ▼
  Por cada fila:
    name  = row.nombre ?? row.name ?? row.material_name
    unit  = row.unidad ?? row.unit
        │
        ▼
  materialCatalog.upsert({ where: { name }, update: { unit }, create: { id, name, unit } })
        │
        ▼
  material_catalog (PostgreSQL)
```

### Cuándo se ejecuta

1. **Bootstrap del servidor**  
   Al arrancar el backend, si las tablas del sistema están vacías, se ejecuta `seedSystem`, que incluye `importMaterials()`.

2. **Seed manual (CLI)**  
   Desde el directorio `backend/`:
   ```bash
   npx ts-node prisma/importMaterials.ts
   ```
   O ejecutando todo el seed del sistema:
   ```bash
   npx ts-node src/scripts/seedSystemData.ts
   ```

### Reglas del import

- Se omite la fila si falta `name` o `unit`.
- Si ya existe un material con el mismo `name`, solo se actualiza `unit`.
- Se usa `upsert` por `name` para evitar duplicados.

---

## 3. Frontend: comportamiento esperado

### Campo de material con autocompletado

- El input de material debe mostrar sugerencias mientras el usuario escribe.
- Las sugerencias provienen de la API `GET /materials/search?q=<texto>`.

### Al seleccionar del catálogo

- Cuando el usuario elige una opción de la lista:
  - El campo **material** toma el `name` del ítem.
  - El campo **unidad** se rellena automáticamente con el `unit` del ítem.

### Entrada manual

- Si el material no está en el catálogo, el usuario puede escribir el nombre libremente.
- En ese caso, el campo **unidad** queda vacío o se puede escribir manualmente.

---

## 4. Arquitectura de extremo a extremo

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         FUENTE DE DATOS                                  │
├─────────────────────────────────────────────────────────────────────────┤
│  data/materials.csv                                                      │
│  Columnas: material_name (o nombre/name), unit (o unidad)                │
└─────────────────────────────────┬───────────────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         CARGA / SEED                                     │
├─────────────────────────────────────────────────────────────────────────┤
│  importMaterials() en seedSystemData.ts (o importMaterials.ts CLI)       │
│  - Lee CSV → mapea columnas → upsert en material_catalog                 │
└─────────────────────────────────┬───────────────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         PERSISTENCIA                                     │
├─────────────────────────────────────────────────────────────────────────┤
│  material_catalog (PostgreSQL)                                           │
│  id, name (unique), unit, created_at                                     │
└─────────────────────────────────┬───────────────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         API                                              │
├─────────────────────────────────────────────────────────────────────────┤
│  GET /materials/search?q=<texto>&limit=10                                │
│  - searchMaterials(query, limit)                                         │
│  - WHERE name ILIKE '%query%' → [{ name, unit }]                          │
└─────────────────────────────────┬───────────────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         FRONTEND                                         │
├─────────────────────────────────────────────────────────────────────────┤
│  Input de material (con autocompletado):                                  │
│    - Debounce → GET /materials/search?q=...                              │
│    - Al seleccionar: rellenar material + unidad                           │
│    - Permitir entrada manual si no está en catálogo                       │
└─────────────────────────────────────────────────────────────────────────┘
```

### Resumen de flujo

| Etapa           | Componente                     | Responsabilidad                                   |
|-----------------|--------------------------------|---------------------------------------------------|
| Fuente          | `data/materials.csv`           | Definir catálogo editable (material_name, unit)  |
| Carga           | `importMaterials()`            | CSV → BD vía upsert                               |
| Persistencia    | `material_catalog`             | Almacenar nombre único + unidad                   |
| API             | `GET /materials/search`        | Búsqueda por `name` (ILIKE)                       |
| UI              | Input + autocompletado         | Sugerencias, relleno de unidad, entrada manual   |

---

## 5. Modelo de datos

```prisma
model MaterialCatalog {
  id        String   @id @default(uuid())
  name      String   @unique
  unit      String
  createdAt DateTime @default(now()) @map("created_at")

  @@map("material_catalog")
}
```

- **name**: nombre del material (único).
- **unit**: unidad de medida (ej. bulto, kg, pieza, viaje).
- Los pedidos usan estos valores para mostrar y filtrar, no se modifican materiales del catálogo desde la UI de pedidos.

---

## 6. Extensión futura del import

Para soportar explícitamente `material_name` en el CSV, agregar en el mapeo:

```ts
const name = (row.material_name ?? row.nombre ?? row.name ?? "").trim();
```

El resto del flujo permanece igual.
