import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Enables forbidden() so the correction-mode page can return a real 403.
  experimental: { authInterrupts: true, serverActions: { bodySizeLimit: "10mb" } },
};

export default nextConfig;
