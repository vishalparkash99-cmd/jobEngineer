import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    env: {
      APP_ENCRYPTION_KEY: "test-encryption-key-that-is-long-enough",
      AUTH_SECRET: "test-auth-secret-that-is-long-enough",
    },
  },
});
