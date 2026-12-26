// The shared detection engine. It knows nothing about any web framework, so the
// Express connector (guard-express) and the Next.js connector (guard-next) both build
// on it. A connector for a new language or framework only has to read the same parts of
// a request (see RequestParts) and send the same events (see SecurityEvent).
export type { SecurityEvent } from "./event";
export { nameDevice } from "./device-name";
export { EventQueue, type EventQueueOptions } from "./event-queue";
export { createHasher, type Hasher } from "./hash";
export { normalizeIp } from "./ip";
export { DecisionPoller, type DecisionPollerOptions } from "./decision-poller";
export { BlockList, type BlockType, type Decisions, type LoginAttempt } from "./block-list";
export { KnownBrowsers } from "./known-browsers";
export { RecentReports } from "./recent-reports";
export { RequestCounter } from "./request-counter";
export { findSqlInjection, matchPattern, type InjectionAttempt, type RequestParts } from "./sql-injection";
