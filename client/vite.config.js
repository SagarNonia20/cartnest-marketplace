import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Proxy /api requests to the local PHP backend so sessions & cookies work cleanly on localhost
const phpTarget = process.env.VITE_API_TARGET || 'http://127.0.0.1:8000';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5178,
    strictPort: true,
    proxy: {
      '/api': {
        target: phpTarget,
        changeOrigin: true
      }
    }
  }
});
