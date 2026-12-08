// `npm run bake`: re-bake the terrain light data (src/world/terrain/bake-data.ts) after changing terrain features.
// Loads the TypeScript bake through Vite's module runner (no extra tooling), then runs it.
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { runnerImport } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { module } = await runnerImport('/tools/bake-terrain.ts', { root, configFile: false, logLevel: 'error' });
await module.main(root);
