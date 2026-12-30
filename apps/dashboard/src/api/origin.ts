// Empty when the page and the API share an origin (Vite proxy, or nginx in the
// Compose setup). Set at build time when the page is hosted elsewhere, as on
// Vercel. These are public addresses, not secrets.
export const API_ORIGIN = import.meta.env.VITE_API_ORIGIN ?? "";
const WORKER_ORIGIN = import.meta.env.VITE_WORKER_ORIGIN ?? "";

export function socketUrl(): string {
  const base = API_ORIGIN || window.location.origin;
  return `${base.replace(/^http/, "ws")}/ws`;
}

// The free host puts idle services to sleep and may refuse to wake them for one
// network (HTTP 429). So each service is asked twice: by the visitor's browser,
// and through this page's own host. The answers do not matter.
export function wakeServices(): void {
  if (!API_ORIGIN) return;
  const urls = [`${API_ORIGIN}/api/health/live`, "/wake/api", "/wake/worker"];
  if (WORKER_ORIGIN) urls.push(WORKER_ORIGIN);
  for (const url of urls) void fetch(url, { mode: "no-cors", cache: "no-store" }).catch(() => {});
}
