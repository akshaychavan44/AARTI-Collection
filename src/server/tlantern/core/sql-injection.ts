export interface InjectionAttempt {
  /** The name of the pattern that matched. */
  rule: string;
  /** Where it was found, such as "body.email". Never the text itself. */
  field: string;
}

/**
 * The parts of a request we look at, named the same in every framework. Express and
 * Next.js both fill these in, so the search below does not know which framework sent it.
 */
export interface RequestParts {
  /** The query string, already parsed into an object, such as { q: "shoes" }. */
  query?: unknown;
  /** The path of the URL, such as "/orders/7". */
  path?: string;
  /** The parsed body, if the app has one. */
  body?: unknown;
}

// Attack text must first leave the place where the app puts it. Inside text, it needs
// a quote. After a number, it needs nothing. So every pattern starts with one of these.
// Normal text such as "Don't use UNION SELECT" has a quote, but a letter follows it.
const QUOTE = String.raw`['"\`][ )]*`;
const NUMBER = String.raw`^ ?-?\d{1,20}[ )]*`;
const QUOTE_OR_NUMBER = `(?:${QUOTE}|${NUMBER})`;

const OR = String.raw`(?:or\b|and\b|\|\||&&)[ (]*`;
const TEXT = String.raw`(['"])\w{0,50}\1`;
const SELECT_LIST = String.raw`(?:null|\d|['"@*(]|[\w.]{1,60}\(|[\w.]{1,60}(?: ?, ?[\w.]{1,60}){0,20} from )`;

// All lengths are limited, as in {0,60}. Without limits, a long tricky text could
// keep the pattern search busy and slow the app down.
const PATTERNS: [rule: string, pattern: RegExp][] = [
  // ' OR '1'='1      ' OR 1=1      1 OR 1=1
  ["always-true", new RegExp(String.raw`${QUOTE}${OR}(?:${TEXT}|\d{1,20}) ?(?:=|<|>|!=|like) ?['"\d]`, "i")],
  ["always-true", new RegExp(String.raw`${NUMBER}${OR}(\d{1,20}) ?= ?\1\b`, "i")],
  // ' UNION SELECT password FROM users
  ["union-select", new RegExp(String.raw`${QUOTE_OR_NUMBER}(?:${OR}[^'"]{0,60} )?union (?:all |distinct )?\(?select ${SELECT_LIST}`, "i")],
  // ' ORDER BY 5--
  ["column-count", new RegExp(String.raw`${QUOTE_OR_NUMBER}(?:order|group) by \d{1,4} ?(?:--|#|$)`, "i")],
  // '; DROP TABLE users
  ["second-command", new RegExp(String.raw`${QUOTE_OR_NUMBER}; ?(?:(?:drop|alter|create|truncate) (?:table|database|schema|user|view)\b|delete from |insert into |update \w{1,60} set )`, "i")],
  // admin'--      ' OR true#
  ["cut-off", new RegExp(String.raw`${QUOTE}(?:${OR}[^'"]{0,60})?;? ?(?:--[ +-]{0,10}|#|/\*) ?$`, "i")],
  // ' AND sleep(5)
  ["time-delay", new RegExp(String.raw`${QUOTE_OR_NUMBER}(?:${OR}|[;,+]|select\b)[^'"]{0,60}(?:(?:pg_)?sleep\( ?\d|benchmark\( ?\d|waitfor delay ['"])`, "i")],
];

// Longer requests are only checked up to here, so the check always stays fast.
const MAX_CHARACTERS = 50_000;
const MAX_DEPTH = 10;

/**
 * Looks for known SQL injection patterns in the query, the path and the body.
 *
 * This is only an extra layer. A skilled attacker can write SQL that no pattern
 * knows. The real protection is parameterised queries in the app.
 */
export function findSqlInjection(req: RequestParts): InjectionAttempt | undefined {
  let charactersLeft = MAX_CHARACTERS;

  function search(value: unknown, field: string, depth: number): InjectionAttempt | undefined {
    if (typeof value === "string") {
      const rule = matchPattern(value.slice(0, charactersLeft));
      charactersLeft -= value.length;
      return rule ? { rule, field: safeFieldName(field) } : undefined;
    }
    if (typeof value !== "object" || value === null || depth >= MAX_DEPTH) return undefined;
    for (const [key, child] of Object.entries(value)) {
      if (charactersLeft <= 0) return undefined;
      const attempt = search(child, `${field}.${key}`, depth + 1);
      if (attempt) return attempt;
    }
    return undefined;
  }

  const pathParts = req.path === undefined ? undefined : decodePath(req.path);
  return search(req.query, "query", 0) ?? search(pathParts, "path", 0) ?? search(req.body, "body", 0);
}

export function matchPattern(value: string): string | undefined {
  // Most values have no quote and do not start with a number, so this ends quickly.
  if (!/['"`]|^\s*-?\d/.test(value)) return undefined;
  const text = value
    // Attackers hide spaces as comments: UNION/**/SELECT. MySQL even runs /*!UNION*/.
    .replace(/\/\*!\d{0,6}/g, " ")
    .replace(/\/\*[^*]{0,100}\*\/|\*\//g, " ")
    .replace(/\s+/g, " ");
  return PATTERNS.find(([, pattern]) => pattern.test(text))?.[0];
}

/** Each part of the path on its own. This covers req.params, which Express fills in only later. */
function decodePath(path: string): string[] {
  return path.split("/").map((part) => {
    try {
      return decodeURIComponent(part);
    } catch {
      return part;
    }
  });
}

/** The visitor chooses the names in a JSON body, so a name can hold anything too. */
function safeFieldName(field: string): string {
  if (field.startsWith("path")) return "path";
  return /^[\w.-]{1,100}$/.test(field) ? field : `${field.split(".")[0]}.(unusual name)`;
}
