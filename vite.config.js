import { defineConfig } from 'vite';

// في التطوير تُمرَّر طلبات /api إلى خادم Express المحلي.
export default defineConfig({
  server: { host: '0.0.0.0', port: 3000, allowedHosts: true, proxy: { '/api': { target: 'http://127.0.0.1:3001', changeOrigin: false } } },
  preview: { host: '0.0.0.0', port: 3000, allowedHosts: true }
});
