import type { BlockList, Decisions } from "./block-list";

const POLL_EVERY_MS = 3000;
const TIMEOUT_MS = 2000;

export interface DecisionPollerOptions {
  endpoint: string;
  apiKey: string;
  blockList: BlockList;
  warn: (message: string) => void;
  pollEveryMs?: number;
  /** How long one question may take. */
  timeoutMs?: number;
  /** False if the app calls refresh() itself, because its host stops timers between requests. */
  usesTimers?: boolean;
}

/** Asks the backend for the active blocks, again and again, in the background. */
export class DecisionPoller {
  readonly #options: Required<DecisionPollerOptions>;
  #timer: NodeJS.Timeout | undefined;
  #isStopped = false;
  #lastProblem: string | undefined;
  #asking: Promise<void> | undefined;
  #askedAt = 0;
  /** Questions have numbers, so a late answer never replaces a newer one. */
  #lastQuestion = 0;
  #lastAnswer = 0;

  constructor(options: DecisionPollerOptions) {
    this.#options = { pollEveryMs: POLL_EVERY_MS, timeoutMs: TIMEOUT_MS, usesTimers: true, ...options };
    if (this.#options.usesTimers) void this.#poll();
  }

  stop(): void {
    this.#isStopped = true;
    clearTimeout(this.#timer);
  }

  /**
   * Asks now, unless the last question is younger than maxAgeMs. Requests at the same moment
   * share one question. It never fails: without an answer, the last known blocks stay.
   */
  refresh(maxAgeMs: number): Promise<void> {
    if (this.#asking) return this.#asking;
    // Not performance.now(), because that clock may stand still while the app is stopped.
    if (Date.now() - this.#askedAt < maxAgeMs) return Promise.resolve();
    this.#askedAt = Date.now();
    this.#asking = this.#ask().finally(() => (this.#asking = undefined));
    return this.#asking;
  }

  /** Always asks a new question, for a decision that must not use an old list. It never fails. */
  refreshNow(): Promise<void> {
    this.#askedAt = Date.now();
    return this.#ask();
  }

  async #poll(): Promise<void> {
    await this.#ask();
    if (this.#isStopped) return;
    // The next question waits for this answer, so slow answers never pile up.
    this.#timer = setTimeout(() => void this.#poll(), this.#options.pollEveryMs);
    this.#timer.unref();
  }

  async #ask(): Promise<void> {
    const { blockList, warn } = this.#options;
    const question = ++this.#lastQuestion;
    try {
      const decisions = await this.#getDecisions();
      if (question < this.#lastAnswer) return;
      blockList.replace(decisions);
      this.#lastAnswer = question;
      this.#lastProblem = undefined;
    } catch (error) {
      // Keep the last known blocks. They end by themselves.
      const problem = error instanceof Error ? error.message : String(error);
      if (problem !== this.#lastProblem) warn(`cannot get the active blocks, will try again (${problem})`);
      this.#lastProblem = problem;
    }
  }

  async #getDecisions(): Promise<Decisions> {
    const response = await fetch(new URL("/api/v1/decisions", this.#options.endpoint), {
      headers: { Authorization: `Bearer ${this.#options.apiKey}` },
      signal: AbortSignal.timeout(this.#options.timeoutMs),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`status ${response.status}`);
    }
    return (await response.json()) as Decisions;
  }
}
