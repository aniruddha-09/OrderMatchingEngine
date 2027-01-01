import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@ome/engine"],
  devIndicators: false,
  experimental: {
    serverActions: {
      bodySizeLimit: "1mb",
    },
  },
};

export default nextConfig;
