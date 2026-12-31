// Puts the test-play pages together (GitHub Pages, branch gh-pages): the way in, and the game under it.
//   node tools/pages/build.mjs OUT [--dark DIST] [--when '12月31日 20:10']
// The game is `dist/` (npm run build first). `--dark` is a build of the branch that has the dark crater, as long as that is not merged.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), args = process.argv.slice(2), out = args[0];
const opt = (k) => { const i = args.indexOf('--' + k); return i < 0 ? null : args[i + 1]; };
if (!out || out.startsWith('--')) throw new Error('where to? node tools/pages/build.mjs OUT');
mkdirSync(out, { recursive: true });
// only what this script makes is cleared: OUT is usually a checkout
for (const f of ['game', 'dark', 'img']) rmSync(join(out, f), { recursive: true, force: true });

const HEAD = '<meta name="robots" content="noindex,nofollow">\n<link rel="manifest" href="../manifest.webmanifest">\n';
function game(from, to, attr = '') {
  if (!existsSync(join(from, 'index.html'))) throw new Error('no build in ' + from);
  cpSync(from, join(out, to), { recursive: true, filter: (f) => !f.endsWith('.map') });
  const page = join(out, to, 'index.html'), html = readFileSync(page, 'utf8');
  if (!html.includes('<html lang="ja">') || !html.includes('<title>')) throw new Error('the page has changed: ' + page);
  writeFileSync(page, html.replace('<html lang="ja">', `<html lang="ja"${attr}>`).replace('<title>', HEAD + '<title>').replace('<!--menu-->', '<br><a href="../">メニューへもどる</a>'));
  for (const f of readdirSync(join(out, to, 'assets')).filter((n) => n.endsWith('.js'))) {
    const p = join(out, to, 'assets', f);
    writeFileSync(p, readFileSync(p, 'utf8').replace(/\n\/\/# sourceMappingURL=.*\s*$/, '\n'));
  }
}
game(join(here, '../../dist'), 'game');
if (opt('dark')) game(opt('dark'), 'dark', ' data-try="dark"');
cpSync(join(here, 'img'), join(out, 'img'), { recursive: true });
for (const f of ['manifest.webmanifest', 'icon.png', 'icon-192.png']) cpSync(join(here, f), join(out, f));
writeFileSync(join(out, 'index.html'), readFileSync(join(here, 'index.html'), 'utf8').replace('<!--when-->', opt('when') ?? ''));
writeFileSync(join(out, '.nojekyll'), '');
