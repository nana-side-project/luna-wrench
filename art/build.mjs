// Regenerates the art of the pilot and the game: runs every art/blender/*.py (except lib_*.py) through headless Blender, in name order.
// Usage: node art/build.mjs [name ...] [-- key=value ...]   e.g. node art/build.mjs rocket -- spp=4
// Set BLENDER to use another binary (default: /usr/local/bin/blender, version 4.2 LTS).
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), 'blender');
const blender = process.env.BLENDER ?? '/usr/local/bin/blender';
const argv = process.argv.slice(2);
const cut = argv.indexOf('--');
const names = (cut < 0 ? argv : argv.slice(0, cut)).map((n) => n.replace(/\.py$/, ''));
const extra = cut < 0 ? [] : argv.slice(cut + 1);

const all = readdirSync(dir)
  .filter((f) => f.endsWith('.py') && !f.startsWith('lib_'))
  .sort();
const unknown = names.filter((n) => !all.includes(`${n}.py`));
if (unknown.length) {
  console.error(`No such script in art/blender: ${unknown.join(', ')}`);
  process.exit(1);
}
for (const f of all) {
  if (names.length && !names.includes(f.slice(0, -3))) continue;
  const t0 = Date.now();
  console.log(`== ${f}`);
  const r = spawnSync(blender, ['-b', '--factory-startup', '--python-exit-code', '1', '-P', join(dir, f), '--', ...extra], {
    stdio: 'inherit', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' }, // no __pycache__ in the repo
  });
  if (r.error || r.status !== 0) {
    console.error(`${f} failed (${r.error?.message ?? `exit code ${r.status ?? r.signal}`})`);
    process.exit(1);
  }
  if (f === 'game_bolt.py' && !extra.length) await import('./shadow-order.mjs'); // sorts the exported file in place
  console.log(`== ${f} done in ${Math.round((Date.now() - t0) / 1000)} s`);
}
