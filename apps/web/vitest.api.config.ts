import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/api/**/*.test.ts"],
    environment: "node",
    testTimeout: 60000,
    hookTimeout: 60000,
    env: {
      DATABASE_URL: process.env.DATABASE_URL ?? "postgresql://ome:ome@127.0.0.1:5432/ome",
    },
  },
});
