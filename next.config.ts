import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The ffmpeg program used to add the end card to shared videos (issue #73) is loaded at run time, so
  // keep it out of the bundle and make sure Vercel ships its binary with that route.
  serverExternalPackages: ['ffmpeg-static'],
  outputFileTracingIncludes: {
    '/api/story-video/\\[id\\]': ['./node_modules/ffmpeg-static/ffmpeg', './lib/assets/story-end-card.png', './lib/assets/story-watermark.png', './lib/assets/plus-jakarta-sans-latin-400.woff'],
    '/api/cover-frames/\\[id\\]': ['./node_modules/ffmpeg-static/ffmpeg'],
  },
};

export default nextConfig;
