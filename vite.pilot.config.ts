import { rename } from 'node:fs/promises';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The visual quality pilot as one self-contained HTML file (models and textures inlined): dist-pilot/index.html.
const asIndex = (): Plugin => ({
  name: 'pilot-as-index',
  async closeBundle() {
    await rename('dist-pilot/pilot.html', 'dist-pilot/index.html');
  },
});

export default defineConfig({
  base: './',
  plugins: [viteSingleFile(), asIndex()],
  build: {
    target: 'es2022', outDir: 'dist-pilot', assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 20_000,
    rollupOptions: { input: 'pilot.html' },
  },
});
