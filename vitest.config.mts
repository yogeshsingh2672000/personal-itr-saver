import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  resolve: {
    alias: {
      "@": fromRoot("./src"),
      // Next.js handles `import "server-only"` itself; in tests it's a no-op.
      "server-only": fromRoot("./test/stubs/server-only.ts"),
    },
  },
  test: {
    // Node by default. Component tests opt in with `// @vitest-environment jsdom`.
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
  },
})
