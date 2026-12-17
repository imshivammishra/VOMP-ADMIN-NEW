// Developed by Builtify.

import { defineConfig, loadEnv, searchForWorkspaceRoot } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

// This app now lives outside the monorepo; shared @vomp packages are still
// resolved from the main repo (node_modules junctions + the types alias below).
const vompMain = path.resolve(__dirname, '../New Vomp Main');

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // The admin talks to the standalone Vomp Admin API in ./server (port 4100)
  // by default. Override with VITE_API_PROXY_TARGET (in .env.local or shell)
  // to point the dev/preview proxy at another API instance.
  const apiProxyTarget =
    env.VITE_API_PROXY_TARGET || process.env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:4100';

  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
        // Resolve @vomp/types from TypeScript source so Rollup can statically
        // analyze all named exports. The CJS dist uses __exportStar which Rollup
        // cannot trace at build time, causing "not exported" errors.
        '@vomp/types': path.resolve(vompMain, 'packages/types/src/index.ts'),
      },
    },
    server: {
      port: 5173,
      host: true,
      // Proxying through the Vite dev server keeps every request same-origin so
      // the main API's httpOnly admin refresh cookie works with no CORS setup.
      proxy: {
        '/api': {
          target: apiProxyTarget,
          changeOrigin: true,
          secure: false,
        },
        '/uploads': {
          target: apiProxyTarget,
          changeOrigin: true,
          secure: false,
        },
      },
      fs: {
        // Allow Vite to serve the symlinked @vomp packages from the main repo.
        allow: [searchForWorkspaceRoot(process.cwd()), vompMain],
      },
    },
    test: {
      environment: 'jsdom',
      setupFiles: './src/test/setup.ts',
    },
  };
});
