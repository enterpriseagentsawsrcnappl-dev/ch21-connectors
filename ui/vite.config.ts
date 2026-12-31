import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// The browser only talks to this origin. Dev and preview servers forward API traffic
// (REST routes, /health, /demo, /openapi.json and Swagger at /docs) to the FastAPI service.
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:19021';

const apiRoutes = ['/v1', '/health', '/demo', '/openapi.json', '/docs'];

const proxy = Object.fromEntries(
  apiRoutes.map((route) => [route, { target: apiTarget, changeOrigin: true, ws: false }]),
);

export default defineConfig({
  plugins: [react()],
  server: { port: 18021, proxy },
  preview: { port: 18021, proxy },
  test: {
    environment: 'jsdom',
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});
