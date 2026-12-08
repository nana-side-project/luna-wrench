import { defineConfig } from 'vite';

// Relative base so the build works from any path (GitHub Pages, a sub-folder, a file host).
export default defineConfig({
  base: './',
  build: { target: 'es2022', sourcemap: true, chunkSizeWarningLimit: 1500 },
  server: { host: true },
});
