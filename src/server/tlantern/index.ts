import type { Request } from "express";
import jwt from "jsonwebtoken";
import { waitUntil } from "@vercel/functions";
import { env } from "../config/env";
import { createGuard } from "./guard";

/** The login token of this request, from the same two places as in requireAuth. */
function readToken(req: Request): string | undefined {
  if (req.cookies?.token) return req.cookies.token;
  const header = req.headers.authorization;
  return header?.startsWith("Bearer ") ? header.split(" ")[1] : undefined;
}

/** Only a token with our signature counts, so nobody can pretend to be another user here. */
function readUserId(req: Request): number | undefined {
  const token = readToken(req);
  if (!token) return undefined;
  try {
    return (jwt.verify(token, env.JWT_SECRET) as { id: number }).id;
  } catch {
    return undefined; // Expired or made up: this visitor is not logged in.
  }
}

/**
 * Reports attacks on this shop to TLantern. Without GUARD_API_KEY, BACKEND_URL and
 * GUARD_HASH_SECRET it switches itself off, and the shop works as before.
 */
export const guard = createGuard({
  apiKey: process.env.GUARD_API_KEY,
  endpoint: process.env.BACKEND_URL,
  hashSecret: process.env.GUARD_HASH_SECRET,
  getUserId: readUserId,
  // Each login makes a new token, so the token stands for the session. Only its hash is sent.
  getSessionId: readToken,
  endSession: (_req, res) => {
    const isProduction = env.NODE_ENV === "production";
    res.clearCookie("token", { httpOnly: true, secure: isProduction, sameSite: isProduction ? "none" : "lax" });
  },
  // Vercel stops the shop between two requests, so the plugin must not count on timers.
  waitUntil,
});
