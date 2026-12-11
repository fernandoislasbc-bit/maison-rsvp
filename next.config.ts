import type { NextConfig } from "next";

const securityHeaders = [
  { key: 'X-Content-Type-Options',    value: 'nosniff' },
  { key: 'X-Frame-Options',           value: 'SAMEORIGIN' },
  { key: 'X-XSS-Protection',          value: '1; mode=block' },
  { key: 'Referrer-Policy',           value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy',        value: 'camera=(self), microphone=(self), geolocation=()' },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
];

const nextConfig: NextConfig = {
  turbopack: {
    root: __dirname,
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [375, 640, 768, 1024, 1280, 1536, 1920],
  },
  compress: true,
  poweredByHeader: false,
  async redirects() {
    return [
      // Per Se Group staff party invitation: short links to share with staff.
      { source: '/perse', destination: '/experiences/per-se-staff-party/index.html', permanent: false },
      { source: '/perse/admin', destination: '/experiences/per-se-staff-party/admin.html', permanent: false },
      // The trends piece is refreshed yearly; its URL is now evergreen.
      {
        source: '/journal/2025-luxury-wedding-website-trends',
        destination: '/journal/luxury-wedding-website-trends',
        permanent: true,
      },
      // Canonical host: maisonrsvp.ca (non-www). 301 everything from www.
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'www.maisonrsvp.ca' }],
        destination: 'https://maisonrsvp.ca/:path*',
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
