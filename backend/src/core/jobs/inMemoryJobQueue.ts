/**
 * Cola FIFO en memoria con concurrencia y tamaño acotados (sin Redis / sin dependencias).
 */

import { logAppError, logAppInfo, logAppWarn } from "../logging/logger";

export type Job = () => Promise<void>;

export type JobMetadata = {
  id?: string;
  scope?: string;
};

export type AddJobResult =
  | { accepted: true; pending: number; running: number; concurrency: number }
  | {
      accepted: false;
      reason: "queue_full";
      pending: number;
      running: number;
      maxPending: number;
    };

export type InMemoryJobQueueStatus = {
  pending: number;
  running: number;
  maxPending: number;
  concurrency: number;
  debug: boolean;
};

type QueuedJob = {
  id: string;
  scope: string;
  queuedAt: number;
  run: Job;
};

export class InMemoryJobQueue {
  private queue: QueuedJob[] = [];
  private running = 0;
  private readonly concurrency: number;
  private readonly maxPending: number;
  private readonly debug: boolean;

  constructor(concurrency = 1, maxPending = 25) {
    this.concurrency = Math.max(1, Math.floor(concurrency) || 1);
    this.maxPending = Math.max(1, Math.floor(maxPending) || 25);
    this.debug = process.env.PAYROLL_QUEUE_DEBUG === "true";
  }

  add(job: Job, metadata?: JobMetadata): AddJobResult {
    if (this.queue.length >= this.maxPending) {
      logAppWarn("inMemoryJobQueue", "Job rejected because queue is full", {
        jobId: metadata?.id ?? null,
        scope: metadata?.scope ?? "job",
        pending: this.queue.length,
        running: this.running,
        maxPending: this.maxPending,
        concurrency: this.concurrency,
      });
      return {
        accepted: false,
        reason: "queue_full",
        pending: this.queue.length,
        running: this.running,
        maxPending: this.maxPending,
      };
    }

    const queuedJob: QueuedJob = {
      id: metadata?.id ?? `job-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      scope: metadata?.scope ?? "job",
      queuedAt: Date.now(),
      run: job,
    };

    this.queue.push(queuedJob);
    if (this.debug) {
      logAppInfo("inMemoryJobQueue", "Job queued", this.stats(queuedJob));
    }
    this.process();
    return {
      accepted: true,
      pending: this.queue.length,
      running: this.running,
      concurrency: this.concurrency,
    };
  }

  private process(): void {
    while (this.running < this.concurrency && this.queue.length > 0) {
      const next = this.queue.shift();
      if (!next) return;

      if (this.debug) {
        logAppInfo("inMemoryJobQueue", "Job started", this.stats(next));
      }

      this.running++;
      const startedAt = Date.now();

      next
        .run()
        .catch((err: unknown) => {
          logAppError(
            "inMemoryJobQueue.job",
            err instanceof Error ? err : new Error(String(err)),
            this.stats(next)
          );
        })
        .finally(() => {
          const durationMs = Date.now() - startedAt;
          if (this.debug) {
            logAppInfo("inMemoryJobQueue", "Job finished", {
              ...this.stats(next),
              durationMs,
            });
          }
          this.running--;
          this.process();
        });
    }
  }

  getStatus(): InMemoryJobQueueStatus {
    return {
      pending: this.queue.length,
      running: this.running,
      maxPending: this.maxPending,
      concurrency: this.concurrency,
      debug: this.debug,
    };
  }

  private stats(job?: QueuedJob): {
    jobId?: string;
    scope?: string;
    pending: number;
    running: number;
    maxPending: number;
    concurrency: number;
    waitMs?: number;
  } {
    return {
      ...(job
        ? {
            jobId: job.id,
            scope: job.scope,
            waitMs: Date.now() - job.queuedAt,
          }
        : {}),
      pending: this.queue.length,
      running: this.running,
      maxPending: this.maxPending,
      concurrency: this.concurrency,
    };
  }
}

const rawConcurrency = Number(process.env.PAYROLL_QUEUE_CONCURRENCY ?? "1");
const rawMaxPending = Number(process.env.PAYROLL_QUEUE_MAX_PENDING ?? "25");
export const payrollQueue = new InMemoryJobQueue(
  Number.isFinite(rawConcurrency) && rawConcurrency > 0 ? rawConcurrency : 1,
  Number.isFinite(rawMaxPending) && rawMaxPending > 0 ? rawMaxPending : 25
);
