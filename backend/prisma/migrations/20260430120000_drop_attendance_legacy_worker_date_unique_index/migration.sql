-- Quita el índice único legado (worker_id, date) creado en la migración inicial.
-- La migración 20260416150000 intentó DROP CONSTRAINT pero el objeto era UNIQUE INDEX;
-- en producción podían coexistir ambos índices y bloquear asistencia en segunda obra.
-- Mantiene attendances_worker_id_project_id_date_key (worker_id, project_id, date).
DROP INDEX IF EXISTS "attendances_worker_id_date_key";
