/**
 * Client-side helper matching the server's strict check so admin UI is never
 * exposed on shared (ais-pre-*) or public/external deployments.
 * NOTE: The server enforces the authoritative check on every admin route and WS event.
 */
export function isClientOnDevAdminHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = (window.location.hostname || '').toLowerCase().trim();
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') return true;
  if (host.startsWith('ais-dev-')) return true;
  return false;
}
