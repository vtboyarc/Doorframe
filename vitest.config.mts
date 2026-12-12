import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["packages/**/*.test.ts", "apps/cli/src/**/*.test.ts", "apps/mcp-server/src/**/*.test.ts", "apps/web/src/**/*.test.ts"]
  }
});
