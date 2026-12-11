import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const API_ORIGIN = process.env.API_ORIGIN ?? 'http://localhost:3001';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Keep PostCSS config local: the repo root has a Next.js PostCSS config that Vite would otherwise inherit.
  css: { postcss: { plugins: [] } },
  server: {
    allowedHosts: ['sb-5bul4babpmsv.vercel.run'],
    proxy: {
      '/api': { target: API_ORIGIN, changeOrigin: true },
    },
  },
});
