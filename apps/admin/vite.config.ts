import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  envDir: fileURLToPath(new URL('../../', import.meta.url)),
  esbuild: { jsx: 'automatic' },
  resolve: {
    alias: {
      '@era/ui': fileURLToPath(new URL('../../packages/ui/index.ts', import.meta.url)),
    },
  },
  optimizeDeps: { include: ['@era/contracts'] },
  build: { commonjsOptions: { include: [/node_modules/, /packages[\\/]contracts[\\/]/] } },
  server: { port: 5174, strictPort: true, proxy: { '/v1': 'http://127.0.0.1:3001' } },
});
