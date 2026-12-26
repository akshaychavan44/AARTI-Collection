/** One event, in the shape that the backend's POST /api/v1/events expects. */
export interface SecurityEvent {
  /** Stays the same when we retry, so the backend can ignore a second copy. */
  eventId: string;
  type:
    | "LOGIN_FAILED"
    | "LOGIN_SUCCEEDED"
    | "SQL_INJECTION_ATTEMPT"
    | "SESSION_SEEN"
    | "RECORD_REFUSED"
    | "OTHERS_RECORD_SENT"
    /** This IP address sent ten requests within a minute. See RequestCounter. */
    | "MANY_REQUESTS";
  ip?: string | undefined;
  accountHash?: string | undefined;
  userHash?: string | undefined;
  sessionHash?: string | undefined;
  deviceHash?: string | undefined;
  /** One of the texts of nameDevice, such as "Chrome on Windows". */
  deviceName?: string | undefined;
  /** Only for a browser that has logged in to this account before. See KnownBrowsers. */
  browserHash?: string | undefined;
  route?: string | undefined;
  /** A hash, because the ID in a URL can also be an email or a token. */
  resourceId?: string | undefined;
  /** The answer that the visitor got. */
  statusCode?: number | undefined;
  details?: { rule: string; field: string } | undefined;
  occurredAt: string;
}
