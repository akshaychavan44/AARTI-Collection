/** One event stands for this many requests. The backend's ScrapingRule uses the same number. */
export const REQUESTS_PER_EVENT = 10;

const WINDOW_MS = 60_000;
const MAX_ADDRESSES = 10_000; // Keeps memory use small.

/** Files that a browser loads by itself. One page can need 50 of them, so they say nothing. */
const PAGE_FILE = /\.(?:css|js|mjs|map|png|jpe?g|gif|svg|webp|avif|ico|woff2?|ttf|otf|mp4|webm|webmanifest)$/i;

/**
 * Counts the requests of each IP address, to find scrapers. An event for every request would
 * fill the database, so only every tenth one is reported, and only if these ten came within a
 * minute. Most visitors never cause an event. An app can run in several copies that each see
 * a part of the requests, so the copies only report, and the backend adds everything up.
 */
export class RequestCounter {
  /** The oldest address is always the first. */
  readonly #counts = new Map<string, { count: number; startedAt: number }>();

  /** Counts one request. True if it is the tenth one within a minute. */
  isTenth(ip: string | undefined, path: string): boolean {
    if (!ip || PAGE_FILE.test(path)) return false;
    // Not performance.now(), because that clock may stand still while the app is stopped.
    const now = Date.now();
    const known = this.#counts.get(ip);
    const current = known && now - known.startedAt < WINDOW_MS ? known : { count: 0, startedAt: now };
    current.count += 1;
    if (current !== known) {
      // A Map keeps the order in which names were added, so this moves the address to the end.
      this.#counts.delete(ip);
      this.#counts.set(ip, current);
      if (this.#counts.size > MAX_ADDRESSES) this.#counts.delete(this.#counts.keys().next().value!);
    }
    if (current.count < REQUESTS_PER_EVENT) return false;
    this.#counts.delete(ip);
    return true;
  }
}
