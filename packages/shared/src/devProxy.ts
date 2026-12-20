// @effect-diagnostics nodeBuiltinImport:off globalTimers:off -- Node HTTP callbacks run outside the Effect runtime.
import type * as NodeHttp from "node:http";

/**
 * Backend paths the web dev server proxies in single-origin browser dev.
 *
 * Two consumers must agree on this list: the Vite proxy map
 * (apps/web/vite.config.ts) that forwards these to the backend, and the
 * server's dev catch-all (apps/server/src/http.ts) that 404s them instead of
 * redirecting back to Vite. Drift is silent and nasty in both directions — a
 * prefix only Vite knows gets answered with index.html; a prefix only the
 * server knows redirect-loops through the proxy.
 */
export const DEV_PROXIED_PATH_PREFIXES = ["/api", "/oauth", "/.well-known", "/ws"] as const;

export function isDevProxiedPath(pathname: string): boolean {
  return DEV_PROXIED_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export const ATTACHMENT_UPLOAD_ROUTE_PREFIX = "/api/attachments/upload";

// Node's requestTimeout is server-wide. Keep the normal five-minute body deadline
// for other routes on both the dev proxy and the production HTTP server.
export function guardNonUploadRequest(request: NodeHttp.IncomingMessage): void {
  if (
    (request.method === "POST" && request.url?.startsWith(`${ATTACHMENT_UPLOAD_ROUTE_PREFIX}/`)) ||
    (!request.headers["content-length"] && !request.headers["transfer-encoding"])
  )
    return;
  const timer = setTimeout(() => {
    if (!request.complete) request.destroy();
  }, 5 * 60_000);
  timer.unref();
  request.once("close", () => clearTimeout(timer));
}
