/**
 * True while `next build` prerenders pages. The build (Docker / CI) has no database, so cached
 * pages render an empty placeholder then; the container regenerates them before taking traffic
 * (see lib/warmup.ts). At runtime, data errors should be thrown instead: for a cached page Next
 * then keeps serving the last good copy rather than caching a broken one.
 */
export function isProductionBuild(): boolean {
  return process.env.NEXT_PHASE === 'phase-production-build';
}
