import {
  isLocalLoopbackHost,
  isWildcardHost,
  normalizeHostname,
} from "@t3tools/shared/hostClassification";

/** How `localhost` on this client relates to an environment's `localhost`. */
export type LoopbackReach =
  /** The same machine, or unknown: `localhost` here reaches the environment's servers. */
  | "local"
  /** Another machine whose ports the desktop app can forward here. */
  | "forwardable"
  /** Another machine the desktop app tunnels to, but cannot forward ports from right now. */
  | "unforwardable"
  /** Another machine, seen from a web browser, which has no forwarding. */
  | "browser";

/** The port of an http(s) URL on a loopback or wildcard host, or null for any other URL. */
export function loopbackUrlPort(url: string): number | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  const host = normalizeHostname(parsed.hostname);
  if (!isLocalLoopbackHost(host) && !isWildcardHost(host)) return null;
  return Number(parsed.port || (parsed.protocol === "https:" ? 443 : 80));
}

/** A URL on another machine's loopback: only the in-app browser reaches it as written. */
export const isRemoteLoopbackUrl = (url: string, reach: LoopbackReach): boolean =>
  reach !== "local" && loopbackUrlPort(url) !== null;
