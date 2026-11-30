import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  esbuild: { jsx: 'automatic' },
  resolve: {
    alias: {
      '@era/ui': fileURLToPath(new URL('../../packages/ui/index.ts', import.meta.url)),
    },
  },
  build: {
    outDir: 'dist/renderer',
    commonjsOptions: { include: [/node_modules/, /packages[\\/]contracts[\\/]/] },
  },
});
