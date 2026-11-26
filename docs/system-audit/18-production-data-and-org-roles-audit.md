# Auditoría: datos Supabase y roles en `organization_users`

Documento consolidado de dos revisiones de solo lectura ejecutadas contra la base referenciada por `DATABASE_URL` en el backend (`backend/.env`). **Confirmar en el dashboard de Supabase** que esa URL corresponde al proyecto considerado producción antes de tomar decisiones operativas.

**Fecha de referencia:** abril 2026.

---

## Parte 1 — Estado de tablas y simulación de migración RBAC

### Ámbito

Tablas revisadas: `role_permissions`, `organization_users`, `organizations`, `workers`, `projects`.

### Métricas observadas (instantánea)

| Métrica | Valor |
|--------|------:|
| Filas en `role_permissions` | 36 |
| Roles distintos en `role_permissions` | 3 (`admin`, `compras`, `residente`) |
| Recursos distintos | 12 |
| Organizaciones (`organizations`) | 6 |
| Filas en `organization_users` | 10 |
| Usuarios en más de una organización | 0 |
| Workers | 29 |
| Projects | 5 |

### `role_permissions`

- La matriz coincide con el diseño del código: **3 × 12 = 36** filas (matriz completa).
- **Duplicados `(role, resource)`:** ninguno detectado por agrupación SQL; el esquema Prisma define `@@unique([role, resource])` en `role_permissions`.
- Los recursos alinean con `RESOURCES` en `permissions.service.ts`.

### Simulación: añadir `organizationId` a permisos por organización

Si cada organización recibiera una **copia completa** de la matriz actual:

- Filas estimadas: **36 × 6 = 216** (producto cartesiano filas actuales × número de organizaciones en ese momento).

**Estrategias de seed típicas:**

- Plantilla por defecto + backfill al crear organización o en migración única.
- Alternativa más liviana: defaults globales + overrides solo donde cambie algo respecto al estándar.

**Riesgos:** revisar todo el código que asume permisos globales; multi-org futuro implica roles por contexto de organización; rollback exige definir qué fila global conservar por `(role, resource)`.

---

## Parte 2 — `organization_users.role` frente a la matriz RBAC

### Modelo en código

- La tabla `role_permissions` solo define roles **`admin`**, **`residente`**, **`compras`**.
- `normalizeRole` en `permissions.service.ts` mapea **`owner`** y **`admin`** (cuenta) a la matriz **`admin`**.
- `ASSIGNABLE_ORG_ROLES` incluye además **`member`**, que **no** tiene filas en `role_permissions`; un usuario con rol `member` intentaría cargar permisos para el rol literal `member` (matriz vacía salvo cambio de modelo o seed).

### Distribución observada en `organization_users`

| Rol almacenado | Filas |
|----------------|------:|
| `owner` | 5 |
| `compras` | 2 |
| `residente` | 2 |
| `admin` | 1 |
| **Total** | **10** |

### Hallazgos

- **Typos / valores fuera del conjunto esperado** (`owner`, `admin`, `residente`, `compras`, `member`): **ninguno**.
- **Filas con rol `member`:** **0** en esta instantánea (no se manifestó el hueco RBAC de `member`).
- **Duplicados `(organization_id, user_id)`:** ninguno.
- **Inconsistencias de formato** (distinto de `LOWER(TRIM(role))`): ninguna.
- **Filas cuyo rol coincide directamente con los tres de matriz** (`admin` / `residente` / `compras`): 5.
- Los **5 `owner`** son coherentes con RBAC al resolverse contra permisos **`admin`** vía `normalizeRole`.

### Vigilancia recomendada

- Monitorizar aparición de **`member`** en producción si las invitaciones lo usan masivamente.
- Validar reglas de negocio de **un solo owner por organización** entre `organizations.owner_id` y filas `organization_users` con rol `owner` (fuera del alcance del conteo SQL anterior).

---

## Consultas SQL de referencia (Supabase SQL Editor)

### Parte 1 — Conteos y migración simulada

```sql
SELECT COUNT(*) FROM role_permissions;
SELECT COUNT(DISTINCT role), COUNT(DISTINCT resource) FROM role_permissions;
SELECT role, resource, COUNT(*) FROM role_permissions GROUP BY role, resource HAVING COUNT(*) > 1;

SELECT COUNT(*) FROM organizations;
SELECT COUNT(*) FROM (
  SELECT user_id FROM organization_users GROUP BY user_id HAVING COUNT(DISTINCT organization_id) > 1
) t;

SELECT COUNT(*) FROM workers;
SELECT COUNT(*) FROM projects;

SELECT (SELECT COUNT(*) FROM role_permissions) * (SELECT COUNT(*) FROM organizations) AS rows_if_full_matrix_per_org;
```

### Parte 2 — Roles de membresía

```sql
SELECT role, COUNT(*) FROM organization_users GROUP BY role ORDER BY 2 DESC;

SELECT id, organization_id, user_id, role
FROM organization_users
WHERE LOWER(TRIM(role)) NOT IN ('owner','admin','residente','compras','member');

SELECT id, role FROM organization_users WHERE role IS DISTINCT FROM LOWER(TRIM(role));
```

---

## Limitaciones

- Los números son **instantáneas**; pueden cambiar con el uso del producto.
- Solo reflejan la base asociada a la **`DATABASE_URL`** usada en la auditoría; otros proyectos (staging, fork) pueden diferir.
