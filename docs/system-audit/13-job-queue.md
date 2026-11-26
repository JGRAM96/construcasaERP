# 13 — Sistema de colas (InMemoryJobQueue)

## Implementación

**Archivo:** `backend/src/core/jobs/inMemoryJobQueue.ts`

- Cola **FIFO** en memoria (`private queue: Job[]`).
- **Concurrencia:** `running` contador; máximo `concurrency` jobs en paralelo (default **1**).
- Configuración: variable de entorno **`PAYROLL_QUEUE_CONCURRENCY`** (parse a número; fallback 1).
- Debug: `PAYROLL_QUEUE_DEBUG=true` loguea tamaño de cola.
- Errores en jobs: `logAppError` sin re-lanzar.

## Uso en nómina

**Export:** `payrollQueue` — instancia global `new InMemoryJobQueue(...)`.

**Consumidor:** `payrollReceipt.service.ts` — función `scheduleIndividualReceiptsPersist` hace `payrollQueue.add(async () => { ... generateIndividualReceipts ... })` para persistir recibos PDF en background.

## Limitaciones (no persistente)

- Trabajos **no sobreviven** a reinicio del proceso.
- No hay retry distribuido ni DLQ.
- En **múltiples instancias** del API (horizontal scaling), cada instancia tiene su propia cola — **no hay coordinación**.

## Riesgos en producción

1. **Pérdida de jobs** al desplegar o crashear el proceso antes de que el job termine.
2. **Duplicación lógica mitigada** solo en un solo nodo (`activePayrollJobs` Set es en memoria local).
3. **Picos de carga:** cola crece en RAM; sin límite máximo de tamaño explícito en código revisado.
