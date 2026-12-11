import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const API_ORIGIN = process.env.API_ORIGIN ?? 'http://localhost:3001';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    allowedHosts: ['sb-5bul4babpmsv.vercel.run'],
    proxy: {
      '/api': { target: API_ORIGIN, changeOrigin: true },
    },
  },
});
