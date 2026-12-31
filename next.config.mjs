/** @type {import('next').NextConfig} */
const security = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];
export default {
  poweredByHeader: false,
  serverExternalPackages: ['linkedom', '@mozilla/readability'],
  async headers() { return [{ source: '/:path*', headers: security }, { source: '/library/:file*', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400' }] }]; },
};
