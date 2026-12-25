import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// One self-contained HTML file (scripts and styles inlined) for sharing a playable preview. It holds the first pack of
// assets only: the later packs would take it over the size a preview may have, so the movies tell themselves in words there.
export default defineConfig({
  base: './',
  resolve: { alias: [{ find: /^\.\.\/assets\/packs$/, replacement: fileURLToPath(new URL('./src/assets/packs-none.ts', import.meta.url)) }] },
  plugins: [viteSingleFile()],
  build: { target: 'es2022', outDir: 'dist-single', assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 4000 },
});
