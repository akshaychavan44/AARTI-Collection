import { randomBytes, timingSafeEqual } from "node:crypto";
import type { Hasher } from "./hash";

const COOKIE = "guard_browser";
const VALID_FOR_SECONDS = 180 * 24 * 60 * 60;
/** Servers refuse a visitor with very long cookies, so a shared computer keeps only its newest accounts. */
const MAX_ACCOUNTS = 10;
/** One account in the cookie: the time when we wrote it, a random number, and the signature. */
const ENTRY = /^\d{1,12}\.[0-9a-f]{32}\.[0-9a-f]{64}$/;

/**
 * Remembers which browsers have logged in to an account, with a cookie in the browser. While
 * somebody attacks the account, only these browsers may log in to it. So a new IP address
 * does not help the attacker, and the real user is not locked out.
 *
 * The cookie logs nobody in. It only allows to try a password. Nobody else can make one,
 * because it is signed, and each entry in it works for one account only.
 *
 * The idea comes from OWASP and is called "device cookies":
 * https://community.owasp.org/Slow_Down_Online_Guessing_Attacks_with_Device_Cookies
 */
export class KnownBrowsers {
  readonly #hash: Hasher;

  constructor(hash: Hasher) {
    this.#hash = hash;
  }

  /** The hash of this browser, or undefined if it has not logged in to this account before. */
  find(cookies: string | undefined, accountHash: string): string | undefined {
    const entry = this.#findEntry(cookies, accountHash);
    return entry && this.#hash("browser", readRandom(entry));
  }

  /**
   * A Set-Cookie header. After it, the browser is known for the next 180 days. The number is
   * new at each login, so nobody can use it to follow a user for a long time.
   */
  remember(cookies: string | undefined, accountHash: string, isHttps: boolean): string {
    const newest = this.#write(accountHash, String(nowInSeconds()), randomBytes(16).toString("hex"));
    const old = this.#findEntry(cookies, accountHash);
    const others = readEntries(cookies).filter((entry) => entry !== old);
    const entries = [newest, ...others].slice(0, MAX_ACCOUNTS);
    const protection = `HttpOnly; SameSite=Lax${isHttps ? "; Secure" : ""}`;
    return `${COOKIE}=${entries.join("_")}; Max-Age=${VALID_FOR_SECONDS}; Path=/; ${protection}`;
  }

  #findEntry(cookies: string | undefined, accountHash: string): string | undefined {
    return readEntries(cookies).find((entry) => {
      return isSame(entry, this.#write(accountHash, readTime(entry), readRandom(entry)));
    });
  }

  #write(accountHash: string, madeAt: string, random: string): string {
    return `${madeAt}.${random}.${this.#hash("browser-cookie", `${accountHash}.${madeAt}.${random}`)}`;
  }
}

/**
 * Anyone can send any cookie, so this leaves out what has a wrong form. It must never throw:
 * an error would let the login go on, and a broken cookie would switch off the block.
 */
function readEntries(cookies = ""): string[] {
  return cookies
    .split(";")
    .map((cookie) => cookie.trim())
    .filter((cookie) => cookie.startsWith(`${COOKIE}=`))
    .flatMap((cookie) => cookie.slice(COOKIE.length + 1).split("_"))
    .filter((entry) => ENTRY.test(entry) && nowInSeconds() - Number(readTime(entry)) <= VALID_FOR_SECONDS);
}

function readTime(entry: string): string {
  return entry.split(".")[0] ?? "";
}

function readRandom(entry: string): string {
  return entry.split(".")[1] ?? "";
}

/** Takes the same time for every wrong signature, so nobody can find it out letter by letter. */
function isSame(a: string, b: string): boolean {
  return a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

function nowInSeconds(): number {
  return Math.floor(Date.now() / 1000);
}
