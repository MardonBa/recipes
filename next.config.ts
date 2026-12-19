import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // In production Vercel serves api/video.py itself. Locally, `npm run dev`
  // runs it on port 5328 (scripts/dev_video.py) and Next forwards to it.
  async rewrites() {
    if (process.env.NODE_ENV !== "development") return [];
    return [{ source: "/api/video", destination: "http://127.0.0.1:5328/api/video" }];
  },
};

export default nextConfig;
