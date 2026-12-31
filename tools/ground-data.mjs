// node tools/ground-data.mjs <out dir> [shapes|south]: writes the grids and shapes the landscape art scripts read (tools/ground-data.ts).
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { runnerImport } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { module } = await runnerImport('/tools/ground-data.ts', { root, configFile: false, logLevel: 'error' });
module.main(resolve(process.argv[2]), process.argv[3]);
