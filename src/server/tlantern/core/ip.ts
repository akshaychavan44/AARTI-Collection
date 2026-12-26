import { isIP, SocketAddress } from "node:net";

/**
 * Writes an IP address in the one form that the backend uses, so that comparing
 * two addresses as text works. Returns undefined if the text is not an IP address.
 */
export function normalizeIp(text: string): string | undefined {
  const ip = text.split("%")[0]!; // Drops a network name, as in fe80::1%eth0.
  if (isIP(ip) === 0) return undefined;
  if (isIP(ip) === 4) return ip;
  const { address } = new SocketAddress({ address: ip, family: "ipv6" });
  // Node.js often writes 203.0.113.7 as ::ffff:203.0.113.7.
  return address.replace(/^::ffff:(?=\d+\.)/, "");
}
