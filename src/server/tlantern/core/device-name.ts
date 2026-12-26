// A visitor's program says its own name in the User-Agent header. Anyone can change that
// name, so the result is a hint and never a proof.

type Names = [pattern: RegExp, name: string][];

/** Normal visitors do not open a website with these. */
const PROGRAMS: Names = [
  [/sqlmap\//, "sqlmap, an attack tool"],
  [/\(Hydra\)/, "Hydra, an attack tool"],
  [/Nmap Scripting Engine/, "Nmap, a scanning tool"],
  [/HeadlessChrome\//, "Chrome, run by a program"],
  [/PowerShell\//, "PowerShell, a program"],
  [/^curl\//, "curl, a program"],
  [/python/i, "Python, a program"],
  [/^(node|axios)\b/, "Node.js, a program"],
  [/^(java|okhttp)\b/i, "Java, a program"],
];

/** The order matters: Edge and Opera also say "Chrome", and Chrome also says "Safari". */
const BROWSERS: Names = [
  [/Edg(A|iOS)?\//, "Edge"],
  [/OP[RT]\//, "Opera"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/(Firefox|FxiOS)\//, "Firefox"],
  [/(Chrome|CriOS)\//, "Chrome"],
  [/Safari\//, "Safari"],
];

/** Here too: Android also says "Linux", and an iPhone also says "Mac". */
const SYSTEMS: Names = [
  [/Android/, "Android"],
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Windows/, "Windows"],
  [/Macintosh/, "Mac"],
  [/CrOS/, "ChromeOS"],
  [/Linux/, "Linux"],
];

/**
 * Describes the visitor's program, for example "Chrome on Windows". The answer is always one
 * of our own texts. The header itself stays in the app, because an attacker can write
 * anything into it, and all its details together could point to one person.
 */
export function nameDevice(userAgent: string | undefined): string {
  if (!userAgent) return "A program that hides its name";
  const program = findName(PROGRAMS, userAgent);
  if (program) return program;
  const browser = findName(BROWSERS, userAgent);
  const system = findName(SYSTEMS, userAgent);
  if (!browser && !system) return "Unknown program";
  return (browser ?? "Unknown browser") + (system ? ` on ${system}` : "");
}

function findName(names: Names, userAgent: string): string | undefined {
  return names.find(([pattern]) => pattern.test(userAgent))?.[1];
}
