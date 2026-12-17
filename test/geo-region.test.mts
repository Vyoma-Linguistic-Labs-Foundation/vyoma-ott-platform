import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveDetailedGeoFromHeaders, resolveGeoFromHeaders } from '../src/lib/geo-region.ts';

function fakeHeaders(map: Record<string, string>) {
  return {
    get(name: string) {
      const target = name.toLowerCase();
      for (const [k, v] of Object.entries(map)) {
        if (k.toLowerCase() === target) return v;
      }
      return null;
    },
  };
}

test('resolveGeoFromHeaders detects India and abroad country headers safely without external API calls', () => {
  assert.deepEqual(resolveGeoFromHeaders(fakeHeaders({ 'x-vercel-ip-country': 'US' })), {
    country: 'US',
    currency: 'USD',
    isAbroad: true,
  });
  assert.deepEqual(resolveGeoFromHeaders(fakeHeaders({ 'cf-ipcountry': 'IN' })), {
    country: 'IN',
    currency: 'INR',
    isAbroad: false,
  });
  assert.deepEqual(
    resolveGeoFromHeaders(fakeHeaders({ 'cloudfront-viewer-country': 'gb' })),
    { country: 'GB', currency: 'USD', isAbroad: true }
  );
  // Unknown / missing headers fall back cleanly to domestic INR
  assert.deepEqual(resolveGeoFromHeaders(fakeHeaders({ 'cf-ipcountry': 'XX' })), {
    country: 'IN',
    currency: 'INR',
    isAbroad: false,
  });
  assert.deepEqual(resolveGeoFromHeaders(fakeHeaders({})), {
    country: 'IN',
    currency: 'INR',
    isAbroad: false,
  });
});

test('resolveDetailedGeoFromHeaders extracts CloudFront, Cloudflare, and Vercel state/region and city headers cleanly', () => {
  assert.deepEqual(
    resolveDetailedGeoFromHeaders(
      fakeHeaders({
        'cloudfront-viewer-country': 'IN',
        'cloudfront-viewer-country-region': 'KA',
        'cloudfront-viewer-country-region-name': 'Karnataka',
        'cloudfront-viewer-city': 'Udupi',
      })
    ),
    {
      country: 'IN',
      currency: 'INR',
      isAbroad: false,
      regionCode: 'KA',
      regionName: 'Karnataka',
      city: 'Udupi',
    }
  );

  assert.deepEqual(
    resolveDetailedGeoFromHeaders(
      fakeHeaders({
        'x-vercel-ip-country': 'US',
        'x-vercel-ip-country-region': 'MI',
        'x-vercel-ip-city': 'Ann%20Arbor',
      })
    ),
    {
      country: 'US',
      currency: 'USD',
      isAbroad: true,
      regionCode: 'MI',
      regionName: null,
      city: 'Ann Arbor',
    }
  );
});
