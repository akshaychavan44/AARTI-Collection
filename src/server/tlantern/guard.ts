import { randomUUID } from "node:crypto";
import type { Request, RequestHandler, Response } from "express";
import {
  BlockList,
  DecisionPoller,
  EventQueue,
  KnownBrowsers,
  type LoginAttempt,
  RecentReports,
  RequestCounter,
  type SecurityEvent,
  createHasher,
  findSqlInjection,
  nameDevice,
  normalizeIp,
} from "./core";

export interface GuardOptions {
  /** From the dashboard. Identifies this app. */
  apiKey: string | undefined;
  /** Address of our backend. Must be https, except on localhost. */
  endpoint: string | undefined;
  /** Any long random text. It never leaves your app. If it changes, old hashes no longer match. */
  hashSecret: string | undefined;
  /**
   * The ID of the logged-in user, or undefined if nobody is logged in. The guard needs this
   * and getSessionId to find stolen sessions and people who open other people's data.
   */
  getUserId?: (req: Request) => string | number | null | undefined;
  /** The ID of the login session. For a JWT, use a part that stays the same, such as "jti". */
  getSessionId?: (req: Request) => string | null | undefined;
  /**
   * How your app forgets a session. The guard calls it when it refuses an ended session.
   * Without it, the browser keeps sending the old cookie, so the user cannot log in again
   * until the block ends. Not needed if the browser sends the token in a header.
   */
  endSession?: (req: Request, res: Response) => unknown;
  /**
   * Only for hosts that stop your app between two requests, such as Vercel. Pass waitUntil from
   * "@vercel/functions". Timers do not run there while the app is stopped, so the guard then
   * works during requests: it sends its events right after each answer, and waitUntil keeps the
   * app awake for that moment. The visitor does not wait for it.
   */
  waitUntil?: (work: Promise<unknown>) => void;
}

/** With waitUntil: how old the list of blocks may be. A login always gets a new one. */
const REQUEST_MAX_AGE_MS = 30_000;
/** With waitUntil: a login waits at most this long for a new list. */
const LOGIN_WAITS_MS = 5000;
/** With waitUntil: long enough for a backend that has to start first. */
const PATIENT_TIMEOUT_MS = 20_000;

interface Login {
  userHash: string;
  sessionHash: string | undefined;
}

export interface Guard {
  /**
   * Refuses blocked IP addresses and ended sessions, and looks for SQL injection and scrapers. Add it
   * after the body parser and after the code that finds out who is logged in, because it
   * needs both. Add it before your routes.
   */
  middleware(): RequestHandler;
  /**
   * Only needed with waitUntil: await it in the login route before isLoginBlocked. It gets the
   * newest blocks, and it waits 5 seconds at most. Without waitUntil, it does nothing.
   */
  refreshBlocks(): Promise<void>;
  /**
   * True if this IP address or this account may not log in at the moment. Ask before
   * you check the password.
   */
  isLoginBlocked(req: Request, login: { account: string }): boolean;
  /** Call this in the login route when the email or password is wrong. */
  loginFailed(req: Request, login: { account: string }): void;
  /**
   * Call this in the login route when the password was right, before you send the answer. It
   * sets a cookie that marks this browser as known for this account. During an attack, only
   * known browsers can log in, so the real user is not locked out.
   */
  loginSucceeded(req: Request, res: Response, login: { account: string; userId: string | number }): void;
  /**
   * Call this when you have loaded a record that belongs to one user. If your app then
   * sends it to somebody else, the owner gets a high-severity incident. Do not call it
   * for people who may see every record, such as an admin.
   */
  reportOwnership(req: Request, record: { resourceId: string | number; ownerId: string | number }): void;
  /** Sends the events that are still waiting. Call it when the app shuts down. */
  close(): Promise<void>;
}

/**
 * The guard must never break the app it protects ("fail open"). So nothing here
 * throws: a problem is only written to the log.
 */
export function createGuard(options: GuardOptions): Guard {
  const { apiKey, endpoint, hashSecret, waitUntil } = options;
  const problem = findProblem(options);
  if (problem || !apiKey || !endpoint || !hashSecret) {
    warn(`${problem}. The guard is off, and the app runs without it.`);
    return {
      middleware: () => (_req, _res, next) => next(),
      async refreshBlocks() {},
      isLoginBlocked: () => false,
      loginFailed() {},
      loginSucceeded() {},
      reportOwnership() {},
      async close() {},
    };
  }

  const hash = createHasher(hashSecret);
  const timing = waitUntil ? { usesTimers: false, timeoutMs: PATIENT_TIMEOUT_MS } : {};
  const queue = new EventQueue({ apiKey, endpoint, warn, ...timing });
  const blockList = new BlockList();
  const poller = new DecisionPoller({ apiKey, endpoint, blockList, warn, ...timing });
  const recentReports = new RecentReports();
  const knownBrowsers = new KnownBrowsers(hash);
  const requestCounter = new RequestCounter();
  /** True after an event that may bring a block, until we have asked for the newest blocks. */
  let mayBringBlock = false;
  /** Requests that loaded a record of somebody else, with the hash of that record. */
  const othersRecords = new WeakMap<Request, string>();

  /** Records an event. "details" is a function, so an error inside it is caught too. */
  function record(req: Request, type: SecurityEvent["type"], details: () => Partial<SecurityEvent>): void {
    try {
      queue.add({
        eventId: randomUUID(),
        type,
        ip: readIp(req),
        deviceHash: hashDevice(req),
        deviceName: nameDevice(req.get("user-agent")),
        route: readRoute(req),
        occurredAt: new Date().toISOString(),
        ...details(),
      });
    } catch (error) {
      warn(`could not record ${type} (${error instanceof Error ? error.message : error})`);
    }
  }

  /** A browser always sends its name. A visitor without one counts as a device of its own. */
  function hashDevice(req: Request): string {
    return hash("device", req.get("user-agent") ?? "");
  }

  /** Who wants to log in, and if this browser did it before. */
  function readAttempt(req: Request, account: string): LoginAttempt {
    const accountHash = hash("account", normalizeAccount(account));
    return { ip: readIp(req), accountHash, browserHash: knownBrowsers.find(req.headers.cookie, accountHash) };
  }

  /** The login of this request, or undefined if nobody is logged in. */
  function readLogin(req: Request): Login | undefined {
    const userId = options.getUserId?.(req);
    // Many apps give every visitor a session. Only one with a user in it is worth stealing.
    if (userId === undefined || userId === null) return undefined;
    const sessionId = options.getSessionId?.(req);
    return { userHash: hash("user", String(userId)), sessionHash: sessionId ? hash("session", sessionId) : undefined };
  }

  /** Tells the backend where a session is in use, so that it can notice a second place. */
  function reportUse(req: Request, login: Login): void {
    const place = `${login.sessionHash} ${readIp(req)} ${hashDevice(req)}`;
    if (login.sessionHash && recentReports.isDue(place)) record(req, "SESSION_SEEN", () => login);
  }

  /** A scraper opens pages much faster than a person. The backend decides how many are too many. */
  function countRequest(req: Request): void {
    if (!requestCounter.isTenth(readIp(req), req.path)) return;
    record(req, "MANY_REQUESTS", () => ({ route: guessRoute(req) }));
    mayBringBlock = true;
  }

  /** Looks at a request that may go on: now, and again after the app has answered. */
  function watch(req: Request, res: Response, login: Login | undefined): void {
    countRequest(req);
    if (login) reportUse(req, login);
    const ip = readIp(req); // After the answer, the connection may be gone.
    res.once("close", () => failOpen(() => reportAnswer(req, res, ip)));
  }

  /** Only after the answer do we know the route and the status. */
  function reportAnswer(req: Request, res: Response, ip: string | undefined): void {
    const { statusCode } = res;
    const othersRecord = othersRecords.get(req);
    if (othersRecord && res.headersSent && statusCode >= 200 && statusCode < 300) {
      record(req, "OTHERS_RECORD_SENT", () => ({ ...readLogin(req), ip, resourceId: othersRecord, statusCode }));
      return;
    }
    if (statusCode !== 403 && statusCode !== 404) return;
    const login = readLogin(req);
    // Only a route such as /orders/:id opens records. /orders is always the same page.
    if (!login || !/[:*]/.test(readRoute(req) ?? "")) return;
    const resourceId = hash("resource", readPath(req));
    if (recentReports.isDue(`${login.userHash} ${resourceId}`)) {
      record(req, "RECORD_REFUSED", () => ({ ...login, ip, resourceId, statusCode }));
    }
  }

  /** Reports SQL injection. If the owner wants it, the request must also not go on. */
  function mustStopSqlInjection(req: Request): boolean {
    const attempt = findSqlInjection(req);
    if (!attempt) return false;
    const mustRefuse = blockList.mayRefuseSqlInjection;
    record(req, "SQL_INJECTION_ATTEMPT", () => ({
      route: guessRoute(req),
      details: attempt,
      statusCode: mustRefuse ? 403 : undefined,
    }));
    return mustRefuse;
  }

  /**
   * With waitUntil: what timers do on other hosts. It must be called while the request runs,
   * because afterwards the host no longer listens.
   */
  function workAfterAnswer(res: Response): void {
    if (!waitUntil) return;
    const answered = new Promise<void>((resolve) => res.once("close", resolve));
    waitUntil(Promise.all([poller.refresh(REQUEST_MAX_AGE_MS), answered.then(sendAndAsk)]));
  }

  /** A scraper is fast, so its block must not wait until the list of blocks is 30 seconds old. */
  async function sendAndAsk(): Promise<void> {
    const mustAsk = mayBringBlock;
    mayBringBlock = false;
    await queue.flush();
    if (mustAsk) await poller.refreshNow();
  }

  /** "async" turns every error of the app's function into one that we can catch here. */
  async function forgetSession(req: Request, res: Response): Promise<void> {
    try {
      await options.endSession?.(req, res);
    } catch (error) {
      warn(`endSession failed (${error instanceof Error ? error.message : error})`);
    }
  }

  return {
    middleware: () => (req, res, next) => {
      failOpen(() => workAfterAnswer(res));
      const login = failOpen(() => readLogin(req));
      if (failOpen(() => blockList.has("BLOCK_IP", readIp(req)))) {
        res.status(403).json({ error: "This request was blocked" });
      } else if (login && blockList.has("END_SESSION", login.sessionHash)) {
        void forgetSession(req, res);
        res.status(401).json({ error: "Please log in again" });
      } else if (failOpen(() => mustStopSqlInjection(req))) {
        res.status(403).json({ error: "This request was blocked" });
      } else {
        failOpen(() => watch(req, res, login));
        next();
      }
    },
    async refreshBlocks() {
      if (!waitUntil) return;
      let timer: NodeJS.Timeout | undefined;
      const enough = new Promise<void>((resolve) => {
        timer = setTimeout(() => {
          warn("the backend is slow, so a login goes on with the last known blocks");
          resolve();
        }, LOGIN_WAITS_MS);
      });
      // The last wrong password may still be on its way, and it may be the one that brings a block.
      await Promise.race([queue.flush().then(() => poller.refreshNow()), enough]);
      clearTimeout(timer);
    },
    isLoginBlocked(req, { account }) {
      return failOpen(() => blockList.refusesLogin(readAttempt(req, account))) ?? false;
    },
    loginFailed(req, { account }) {
      record(req, "LOGIN_FAILED", () => readAttempt(req, account));
    },
    loginSucceeded(req, res, { account, userId }) {
      record(req, "LOGIN_SUCCEEDED", () => ({ ...readAttempt(req, account), userHash: hash("user", String(userId)) }));
      if (res.headersSent) {
        warn("loginSucceeded was called after the answer, so this browser stays unknown");
        return;
      }
      failOpen(() => {
        const { accountHash } = readAttempt(req, account);
        res.append("Set-Cookie", knownBrowsers.remember(req.headers.cookie, accountHash, req.secure));
      });
    },
    reportOwnership(req, { resourceId, ownerId }) {
      failOpen(() => {
        // A database gives a number and a token gives text, so we compare both as text.
        if (String(options.getUserId?.(req)) !== String(ownerId)) {
          othersRecords.set(req, hash("resource", String(resourceId)));
        }
      });
    },
    close() {
      poller.stop();
      return queue.close();
    },
  };
}

function findProblem({ apiKey, endpoint, hashSecret }: GuardOptions): string | undefined {
  if (!apiKey) return "apiKey is missing";
  if (!hashSecret) return "hashSecret is missing";
  if (!endpoint || !URL.canParse(endpoint)) return "endpoint is missing or is not a URL";
  const { protocol, hostname } = new URL(endpoint);
  const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
  if (protocol !== "https:" && !(protocol === "http:" && isLocal)) {
    return "endpoint must use https, or the API key could be read on the way";
  }
  return undefined;
}

/** Ravi@Example.com and ravi@example.com are one account, so they need one hash. */
function normalizeAccount(account: string): string {
  return account.trim().toLowerCase();
}

/**
 * Express decides the IP with its "trust proxy" setting. If that is set too
 * loosely, a visitor can put any text here, so we only pass on a real IP.
 */
function readIp(req: Request): string | undefined {
  return req.ip === undefined ? undefined : normalizeIp(req.ip);
}

/** If a check itself fails, the answer is undefined and the visitor may go on. */
function failOpen<T>(check: () => T): T | undefined {
  try {
    return check();
  } catch (error) {
    warn(`a check failed, so the request goes on (${error instanceof Error ? error.message : error})`);
    return undefined;
  }
}

/** The path of the URL, without the part after the question mark. */
function readPath(req: Request): string {
  return req.originalUrl.split("?", 1)[0]!;
}

// The pattern, such as /orders/:id, and not the real URL, which may hold private data.
// A router knows only its own part of the pattern. The start comes from the URL, and
// there we keep only plain words, so /users/42/orders/7 becomes /users/*/orders/:id.
function readRoute(req: Request): string | undefined {
  const pattern: unknown = req.route?.path;
  if (typeof pattern !== "string") return undefined;
  const ownParts = pattern.split("/").filter(Boolean);
  const urlParts = readPath(req).split("/").filter(Boolean);
  const start = urlParts
    .slice(0, Math.max(0, urlParts.length - ownParts.length))
    .map((part) => (/^([a-z_-]{1,40}|v\d{1,2})$/i.test(part) ? part : "*"));
  return `/${[...start, ...ownParts].join("/")}`.slice(0, 200);
}

/**
 * In the middleware, Express has not chosen a route yet. We send only the first part
 * of the path, as in /orders/*, because the rest may be private or the attack itself.
 */
function guessRoute(req: Request): string {
  const [first = "", ...rest] = req.path.split("/").slice(1);
  const start = /^[A-Za-z_-]{0,40}$/.test(first) ? `/${first}` : "/*";
  return (req.baseUrl + start + (rest.length > 0 && start !== "/*" ? "/*" : "")).slice(0, 200);
}

const recentWarnings = new RecentReports();

/** Repeats a warning at most once a minute, so that one mistake does not fill the app's log. */
function warn(message: string): void {
  if (recentWarnings.isDue(message)) console.warn(`[guard] ${message}`);
}
