# Migraciones antiguas (solo consulta)

Prisma no lee esta carpeta. Son las 63 migraciones de la época de Supabase.
18 fallan en una base vacía porque varias tablas se crearon a mano en Supabase.
Las sustituye `../migrations/0_init`, que crea la base completa de una vez.

- Base nueva: `prisma migrate deploy` aplica `0_init` y nada más.
- No ejecutar `0_init` sobre una base que ya tenga las tablas de Supabase: fallará.
  Para traer datos viejos, crear la base nueva y cargar solo los datos.

Se rescató de aquí: las llaves foráneas de `suppliers` y `contract_templates_custom` hacia
`organizations`, el índice de `material_purchases.supplier_id` y los permisos por rol
(con los valores vigentes de `src/scripts/seedRolePermissions.ts`).

No se rescató: los rellenos de datos históricos ni la organización "Contratos legados",
que ningún código usa.
