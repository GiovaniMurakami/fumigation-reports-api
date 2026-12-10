import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
    clearMocks: true,
    restoreMocks: true,
    unstubGlobals: true,
    unstubEnvs: true,
    coverage: {
      provider: "v8",
      include: [
        "src/casosDeUso/**/*.ts",
        "src/dominio/**/*.ts",
        "src/helpers/**/*.ts",
        "src/middlewares/**/*.ts",
        "src/infra/**/*.ts",
      ],
    },
  },
});
