/**
 * Next.js instrumentation hooks (see node_modules/next/dist/docs/.../instrumentation.md).
 *
 * register()       once per server start: starts the daily scheduled jobs (lib/scheduled-jobs.ts)
 * onRequestError() every server error in pages, route handlers and server actions: one JSON log
 *                  line with "level":"error", which feeds the AppErrors CloudWatch alarm
 *                  (infra/ott-app.yaml). The digest matches the "Reference" on the error page.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.NEXT_PHASE === 'phase-production-build') return; // not during `next build`
  const { startScheduledJobs } = await import('./lib/scheduled-jobs');
  startScheduledJobs();
}

export function onRequestError(
  error: unknown,
  request: { path: string; method: string },
  context: { routePath: string; routeType: string },
) {
  const err = error as { message?: string; digest?: string; name?: string } | null;
  console.error(JSON.stringify({
    level: 'error',
    event: 'request_error',
    message: err?.message || String(error),
    name: err?.name,
    digest: err?.digest,
    method: request.method,
    // Path without the query string: queries can carry tokens or personal data
    path: request.path.split('?')[0],
    route: context.routePath,
    routeType: context.routeType,
  }));
}
