/**
 * File de traitement des webhooks fournisseurs (Garmin push, notifications Polar…).
 * Le endpoint répond 200 immédiatement (exigence Garmin : < 30 s), puis le payload est traité ici
 * avec reprise exponentielle (1 s, 4 s, 16 s, 64 s, 256 s) et file d'échecs (dead letter).
 * En production : file persistante (ex. PostgreSQL SKIP LOCKED / Redis Streams) hébergée HDS.
 */
export interface Job<T = unknown> {
  id: string;
  kind: string;
  payload: T;
  attempts: number;
  nextAt: number;
  lastError?: string;
}

export class RetryQueue {
  private jobs: Job[] = [];
  readonly dead: Job[] = [];
  readonly done: string[] = [];
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private handler: (job: Job) => Promise<void> | void,
    private maxAttempts = 5,
  ) {}

  push(kind: string, payload: unknown) {
    const job: Job = { id: `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, kind, payload, attempts: 0, nextAt: Date.now() };
    this.jobs.push(job);
    this.kick();
    return job.id;
  }

  stats() {
    return { pending: this.jobs.length, dead: this.dead.length, done: this.done.length };
  }

  private running = false;
  /** Un nouveau travail est traité tout de suite, même si un autre attend sa reprise plus tard. */
  private kick() {
    if (this.running) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.tick(), 0);
  }

  private async tick() {
    this.timer = null;
    this.running = true;
    const now = Date.now();
    const ready = this.jobs.filter((j) => j.nextAt <= now);
    for (const job of ready) {
      try {
        await this.handler(job);
        this.jobs = this.jobs.filter((j) => j !== job);
        this.done.push(job.id);
      } catch (e) {
        job.attempts++;
        job.lastError = (e as Error).message;
        if (job.attempts >= this.maxAttempts) {
          this.jobs = this.jobs.filter((j) => j !== job);
          this.dead.push(job);
        } else job.nextAt = Date.now() + 1000 * 4 ** (job.attempts - 1);
      }
    }
    this.running = false;
    if (this.jobs.length) {
      const next = Math.min(...this.jobs.map((j) => j.nextAt));
      this.timer = setTimeout(() => this.tick(), Math.max(0, next - Date.now()));
    }
  }
}
