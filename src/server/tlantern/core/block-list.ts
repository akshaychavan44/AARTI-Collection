import { normalizeIp } from "./ip";

export type BlockType =
  | "BLOCK_IP"
  | "BLOCK_LOGIN_FROM_IP"
  | "BLOCK_LOGIN_FROM_BROWSER"
  | "LOCK_ACCOUNT"
  | "ONLY_KNOWN_BROWSERS"
  | "END_SESSION";

/** The answer of the backend's GET /api/v1/decisions. */
export interface Decisions {
  /** False in monitor mode, and if the owner has switched the SQL injection rule off. */
  refuseSqlInjection: boolean;
  blocks: { type: BlockType; target: string; secondsLeft: number }[];
}

/** Somebody wants to log in. */
export interface LoginAttempt {
  ip: string | undefined;
  accountHash: string;
  /** Undefined if this browser has not logged in to this account before. */
  browserHash: string | undefined;
}

/**
 * The plugin's own copy of the active blocks. Checking it needs no network, so it
 * costs almost no time. Every block ends by itself, even if the backend is down.
 */
export class BlockList {
  #mayRefuseSqlInjection = false;
  #endTimes = new Map<string, number>();

  /** False until the backend says otherwise, so a new plugin starts by only watching. */
  get mayRefuseSqlInjection(): boolean {
    return this.#mayRefuseSqlInjection;
  }

  replace({ refuseSqlInjection, blocks }: Decisions): void {
    // Builds the new list first. If the answer is damaged, the old list stays.
    const endTimes = new Map<string, number>();
    for (const { type, target, secondsLeft } of blocks) {
      const isIp = type === "BLOCK_IP" || type === "BLOCK_LOGIN_FROM_IP";
      const name = isIp ? normalizeIp(target) : target;
      endTimes.set(`${type} ${name}`, performance.now() + secondsLeft * 1000);
    }
    this.#endTimes = endTimes;
    this.#mayRefuseSqlInjection = refuseSqlInjection;
  }

  has(type: BlockType, target: string | undefined): boolean {
    const endTime = this.#endTimes.get(`${type} ${target}`);
    return endTime !== undefined && performance.now() < endTime;
  }

  /**
   * True if this login must not go on. A known browser answers only for its own mistakes, so
   * an attacker cannot lock out the real user, not even from the same IP address.
   */
  refusesLogin({ ip, accountHash, browserHash }: LoginAttempt): boolean {
    if (browserHash) return this.has("BLOCK_LOGIN_FROM_BROWSER", browserHash);
    return (
      this.has("BLOCK_LOGIN_FROM_IP", ip) ||
      this.has("LOCK_ACCOUNT", accountHash) ||
      this.has("ONLY_KNOWN_BROWSERS", accountHash)
    );
  }
}
