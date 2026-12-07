import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  turbopack: {
    root: path.resolve(__dirname),
  },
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
    optimizePackageImports: ["lucide-react", "date-fns"],
  },
};

export default nextConfig;
