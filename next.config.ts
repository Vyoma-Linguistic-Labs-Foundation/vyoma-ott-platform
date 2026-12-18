import type { NextConfig } from "next";

import path from 'path';

const nextConfig: NextConfig = {
  // Version-skew protection: each build gets its own id (the git commit, set by the deploy
  // workflow). A tab still running an older build then does a full reload instead of calling
  // Server Actions / loading files the new build no longer has ("Server Action not found", 404s).
  ...(process.env.NEXT_DEPLOYMENT_ID ? { deploymentId: process.env.NEXT_DEPLOYMENT_ID } : {}),
  compress: true,
  poweredByHeader: false,
  serverExternalPackages: ['geoip-lite'],
  allowedDevOrigins: [
    'localhost:3000',
    '*.loca.lt',
    '*.lhr.life'
  ],
  devIndicators: {
    buildActivity: false,
    appIsrStatus: false,
  } as any,
  turbopack: {
    root: process.cwd(),
  },
  experimental: {
    optimizePackageImports: ['@aws-sdk/client-s3', '@google/genai'],
  },
  ...(process.env.BUILD_STANDALONE === 'true' ? { output: 'standalone' } : {}),
  outputFileTracingIncludes: {
    '/*': ['./global-bundle.pem'],
  },
  outputFileTracingExcludes: {
    '/api/**': ['./public/uploads/**/*', './public/assets/**/*'],
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 86400,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**', // Allow any HTTPS domain for extreme flexibility since image sources vary
      },
    ],
  },
  async redirects() {
    return [
      { source: '/videos', destination: '/video', permanent: true },
      { source: '/ebooks', destination: '/ebook', permanent: true },
      { source: '/e-books', destination: '/ebook', permanent: true },
      { source: '/audiobooks', destination: '/audiobook', permanent: true },
      { source: '/podcasts', destination: '/podcast', permanent: true },
      { source: '/games', destination: '/game', permanent: true },
      { source: '/blogs', destination: '/blog', permanent: true },
      { source: '/blogs/:slug*', destination: '/blog/:slug*', permanent: true },
      { source: '/faqs', destination: '/faq', permanent: true },
      { source: '/about', destination: '/about-us', permanent: true },
      { source: '/courses', destination: '/explore', permanent: true },
      { source: '/pricing', destination: '/subscribe', permanent: true },
      { source: '/micro-learning', destination: '/shorts', permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: '/admin/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-store, no-cache, must-revalidate, private',
          },
        ],
      },
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(self), geolocation=()',
          },
        ],
      },
      {
        source: '/fonts/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/assets/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
