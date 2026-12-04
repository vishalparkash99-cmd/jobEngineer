import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "pdf-parse",
    "mammoth",
    "playwright",
    "playwright-core",
    "googleapis",
    "bcryptjs",
    "bullmq",
    "ioredis",
    "docx",
    "pdf-lib",
    "rss-parser",
  ],
  experimental: {
    serverActions: {
      bodySizeLimit: "15mb",
    },
  },
};

export default nextConfig;
