import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // članovi šalju slike (screenshot, grb) za kvizove ekipe
  experimental: { serverActions: { bodySizeLimit: '8mb' } },
};

export default nextConfig;
