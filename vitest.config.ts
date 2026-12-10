import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    pool: 'forks',
    server: {
      deps: {
        // The vendored simulator runtime is plain ESM + WASM: load it with Node itself, untransformed
        // (as the browser does), instead of through Vite.
        external: [/[\/]public[\/]simulator[\/]/],
      },
    },
  },
});
