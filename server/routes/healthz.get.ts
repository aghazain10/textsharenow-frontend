/**
 * GET /healthz
 *
 * Lightweight liveness check for the deploy script and uptime monitoring.
 * Deliberately does not touch Redis or any external service, so a 200 only
 * means the Nitro process is up and serving requests.
 */
export default defineEventHandler((event) => {
    setHeader(event, "Cache-Control", "no-store");
    return { ok: true };
});
