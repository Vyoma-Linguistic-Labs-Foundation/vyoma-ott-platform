import { revalidatePath } from 'next/cache';

/**
 * Cache warm-up for pages served from the ISR cache (home, explore, static client pages).
 *
 * `next build` has no database, so those pages are prerendered with placeholder data, and Next
 * treats build-time pages as fresh for one revalidate period (60 s) after the server starts - so
 * without this, every deploy would serve empty pages for about a minute.
 *
 * The load balancer health check calls warmUp() (from a route handler):
 *  1. revalidatePath('/', 'layout') marks every page from the build for regeneration on its next visit
 *  2. each path in WARMUP_PATHS is requested until a freshly regenerated copy is cached
 * Until then the health check answers 503, so the container receives no traffic.
 *
 * Off unless WARMUP_PATHS is set (the Docker image sets it), so local development is unaffected.
 */
const paths = (process.env.WARMUP_PATHS || '')
  .split(',')
  .map((p) => p.trim())
  .filter(Boolean);

let state: 'idle' | 'running' | 'done' = paths.length ? 'idle' : 'done';

async function regenerate(path: string) {
  const url = `http://127.0.0.1:${process.env.PORT || 3000}${path}`;
  // After revalidatePath the next request regenerates the page (MISS/STALE/REVALIDATED); done once
  // a cached copy is served after that (HIT). Give up after ~20 s so a slow DB cannot keep the
  // task unhealthy forever.
  let regenerated = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'x-warmup': '1' }, cache: 'no-store' });
      await res.arrayBuffer();
      const cache = res.headers.get('x-nextjs-cache');
      if (res.ok && cache === null) return; // route is not cached at all
      if (res.ok && cache !== 'HIT') regenerated = true;
      if (res.ok && cache === 'HIT' && regenerated) return;
    } catch {
      // server not accepting connections yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  console.warn(`Warm-up: ${path} not confirmed fresh, continuing`);
}

/** Returns true once warm-up has finished; starts it on the first call. */
export function warmUp(): boolean {
  if (state === 'idle') {
    state = 'running';
    // Must run synchronously inside the route handler that called warmUp()
    revalidatePath('/', 'layout');
    const started = Date.now();
    Promise.all(paths.map(regenerate)).finally(() => {
      state = 'done';
      console.log(`Warm-up finished in ${Date.now() - started} ms: ${paths.join(', ')}`);
    });
  }
  return state === 'done';
}
