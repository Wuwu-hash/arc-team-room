import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
      {
        // the room's models: cache for a day, then serve the cached copy while checking for a newer one,
        // so repeat visits skip the ~3.5 MB download (rename a model if it ever changes)
        source: "/models/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
    ];
  },
};

export default nextConfig;
