// frontend/vite.config.js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// During `npm run dev` we proxy /api → the local backend so the browser
// makes same-origin requests (no CORS). The backend defaults to port 3000.
// Override with VITE_API_PROXY_TARGET if you put the backend somewhere else.
const API_PROXY_TARGET = process.env.VITE_API_PROXY_TARGET || 'http://localhost:3000';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: API_PROXY_TARGET, changeOrigin: true },
      '/health': { target: API_PROXY_TARGET, changeOrigin: true },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/__tests__/setup.js'],
  },
});
