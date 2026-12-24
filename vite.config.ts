import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    host: '127.0.0.1',
    port: 3456,
    strictPort: true,
  },
  build: {
    target: 'es2022',
    sourcemap: true,
  },
});
