import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // članovi šalju slike (screenshot, grb) za kvizove ekipe
  experimental: {
    serverActions: { bodySizeLimit: '8mb' },
    // povratak na stranicu koju si upravo gledao je trenutan (30 s se pamti u pregledniku)
    staleTimes: { dynamic: 30 },
  },
};

export default nextConfig;
