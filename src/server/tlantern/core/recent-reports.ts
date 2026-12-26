const REPORT_AGAIN_AFTER_MS = 60_000;
const MAX_NAMES = 10_000; // Keeps memory use small.

/**
 * Remembers what the plugin reported in the last minute. Without it, every click of
 * a logged-in user would be one more event.
 */
export class RecentReports {
  /** When each name was last reported. The oldest one is always the first. */
  readonly #times = new Map<string, number>();

  /** True if this name was not reported in the last minute. From now on, it was. */
  isDue(name: string): boolean {
    const now = performance.now();
    const last = this.#times.get(name);
    if (last !== undefined && now - last < REPORT_AGAIN_AFTER_MS) return false;
    // A Map keeps the order in which names were added, so this moves the name to the end.
    this.#times.delete(name);
    this.#times.set(name, now);
    if (this.#times.size > MAX_NAMES) this.#times.delete(this.#times.keys().next().value!);
    return true;
  }
}
