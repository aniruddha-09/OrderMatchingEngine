import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@ome/engine"],
  experimental: {
    serverActions: {
      bodySizeLimit: "1mb",
    },
  },
};

export default nextConfig;
