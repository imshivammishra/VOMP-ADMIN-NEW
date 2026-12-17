// Developed by Builtify.

import { defineConfig, loadEnv, searchForWorkspaceRoot } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

// Shared packages are vendored inside this repo for standalone builds (CI/Contabo).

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
      alias: [
        { find: '@', replacement: path.resolve(__dirname, './src') },
        { find: '@vomp/types', replacement: path.resolve(__dirname, 'packages/types/src/index.ts') },
        { find: '@vomp/sdk', replacement: path.resolve(__dirname, 'packages/sdk/src/index.ts') },
        { find: '@vomp/utils', replacement: path.resolve(__dirname, 'packages/utils/src/index.ts') },
        { find: '@vomp/ui/styles.css', replacement: path.resolve(__dirname, 'packages/ui/src/styles.css') },
        { find: '@vomp/ui', replacement: path.resolve(__dirname, 'packages/ui/src/index.ts') },
      ],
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
        allow: [searchForWorkspaceRoot(process.cwd())],
      },
    },
    test: {
      environment: 'jsdom',
      setupFiles: './src/test/setup.ts',
    },
  };
});
