import { createHmac } from "node:crypto";

type Kind = "account" | "user" | "session" | "device" | "resource" | "browser" | "browser-cookie";
export type Hasher = (kind: Kind, value: string) => string;

/**
 * Hides private values before they leave the app. The same value always gives the
 * same hash, so the backend can count it without knowing it.
 *
 * A plain SHA-256 would not be enough: anyone could hash a list of common emails
 * and compare. An HMAC also needs the secret, which never leaves this app.
 */
export function createHasher(secret: string): Hasher {
  // "kind" keeps an account and a user with the same text from looking equal.
  return (kind, value) => createHmac("sha256", secret).update(`${kind}:${value}`).digest("hex");
}
