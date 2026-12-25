import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// One self-contained HTML file: models, textures, script and styles inlined.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  server: { port: 4911, strictPort: true },
  preview: { port: 4911, strictPort: true },
  build: { target: 'es2022', outDir: 'dist-single', assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 20_000 },
});
