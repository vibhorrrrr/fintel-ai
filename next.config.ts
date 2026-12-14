import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  turbopack: { root: __dirname },
  outputFileTracingIncludes: { "/**": ["./data/snapshot.json"] },
  async redirects() {
    return [
      { source: "/research", destination: "/screener", permanent: true },
      { source: "/how-it-works", destination: "/methodology", permanent: true },
    ];
  },
};

export default nextConfig;
