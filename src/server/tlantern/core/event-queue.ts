import type { SecurityEvent } from "./event";

const BATCH_SIZE = 100; // The backend refuses bigger batches.
const MAX_WAITING = 1000; // Keeps memory use small while the backend is down.
const SEND_AFTER_MS = 1000;
const RETRY_AFTER_MS = 5000;
const TIMEOUT_MS = 2000;

export interface EventQueueOptions {
  endpoint: string;
  apiKey: string;
  warn: (message: string) => void;
  sendAfterMs?: number;
  retryAfterMs?: number;
  /** How long one attempt may take. */
  timeoutMs?: number;
  /** False if the app calls flush() itself, because its host stops timers between requests. */
  usesTimers?: boolean;
}

/**
 * Collects events and sends them in the background. The app never waits for it,
 * and an error here never reaches the app.
 */
export class EventQueue {
  readonly #options: Required<EventQueueOptions>;
  #waiting: SecurityEvent[] = [];
  #timer: NodeJS.Timeout | undefined;
  #sending: Promise<void> | undefined;
  #lastProblem: string | undefined;

  constructor(options: EventQueueOptions) {
    this.#options = {
      sendAfterMs: SEND_AFTER_MS,
      retryAfterMs: RETRY_AFTER_MS,
      timeoutMs: TIMEOUT_MS,
      usesTimers: true,
      ...options,
    };
  }

  add(event: SecurityEvent): void {
    this.#waiting.push(event);
    this.#dropOldest();
    this.#sendLater(this.#options.sendAfterMs);
  }

  /** Sends what is waiting now. If that fails, the events wait for the next flush. */
  async flush(): Promise<void> {
    while (this.#sending) await this.#sending;
    if (this.#waiting.length > 0) await this.#send();
  }

  /** Sends what is left. Call it when the app shuts down. */
  async close(): Promise<void> {
    await this.#sending;
    await this.#send();
    clearTimeout(this.#timer);
  }

  #sendLater(delay: number): void {
    if (!this.#options.usesTimers || this.#timer || this.#sending) return;
    this.#timer = setTimeout(() => void this.#send(), delay);
    // Without this, the timer would keep the app running after it wants to stop.
    this.#timer.unref();
  }

  async #send(): Promise<void> {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    this.#sending = this.#sendAllBatches();
    await this.#sending;
    this.#sending = undefined;
    if (this.#waiting.length > 0) {
      this.#sendLater(this.#lastProblem ? this.#options.retryAfterMs : this.#options.sendAfterMs);
    }
  }

  async #sendAllBatches(): Promise<void> {
    while (this.#waiting.length > 0) {
      const batch = this.#waiting.splice(0, BATCH_SIZE);
      try {
        await this.#post(batch);
      } catch (error) {
        // The backend is down or busy. Keep the events and try again later.
        this.#waiting.unshift(...batch);
        this.#dropOldest();
        this.#report(`cannot reach the backend, will retry (${error instanceof Error ? error.message : error})`);
        return;
      }
    }
  }

  async #post(batch: SecurityEvent[]): Promise<void> {
    const response = await fetch(new URL("/api/v1/events", this.#options.endpoint), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.#options.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ events: batch }),
      signal: AbortSignal.timeout(this.#options.timeoutMs),
    });
    await response.body?.cancel();

    if (response.status === 429 || response.status >= 500) {
      throw new Error(`status ${response.status}`);
    }
    // Any other error will not go away by itself, so sending it again is useless.
    this.#report(response.ok ? undefined : `the backend refused events with status ${response.status}, check the API key`);
  }

  #dropOldest(): void {
    const extra = this.#waiting.length - MAX_WAITING;
    if (extra > 0) this.#waiting.splice(0, extra);
  }

  /** Warns once per problem, so a long outage does not fill the app's log. */
  #report(problem: string | undefined): void {
    if (problem && problem !== this.#lastProblem) this.#options.warn(problem);
    this.#lastProblem = problem;
  }
}
