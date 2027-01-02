import type { NextConfig } from 'next';
import { SECURITY_HEADERS, CSP_REPORT_ONLY } from './components/lib/security-headers';

const nextConfig: NextConfig = {
  outputFileTracingExcludes: { '*': ['./node_modules/tree-sitter-wasms/**/*'] },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'avatars.githubusercontent.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'user-images.githubusercontent.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'github.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '*.githubusercontent.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '*.gravatar.com',
        pathname: '/**',
      },
    ],
  },
  // The old Netlify address forwards to the real one, so Google keeps one copy of the site instead of two.
  async redirects() {
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'oshunt.netlify.app' }],
        destination: 'https://oshunt.in/:path*',
        permanent: true,
      },
    ];
  },
  async headers() {
    return [{ source: '/:path*', headers: [...SECURITY_HEADERS, CSP_REPORT_ONLY] }];
  },
};

export default nextConfig;
import('@opennextjs/cloudflare').then(m => m.initOpenNextCloudflareForDev());