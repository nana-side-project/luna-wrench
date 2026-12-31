// Takes the pictures that go through Mira while she loses them (movie B, src/world/memory-loss.ts) with the game's own models and light, and
// writes them side by side, grey, into src/assets/textures/memories.jpg; the amber is put on when they are shown. Run it again when a model in them changes.
//   node tools/memory-pictures.mjs [--look <folder>: also each in colour] [--only 1,5]
// The hill and the one who waves (picture 5) stand only here; chapter 2's movie of that morning should look like it.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { chromium } = await import(process.env.LW_PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs');
const { createServer } = await import('vite');
const args = process.argv.slice(2), opt = (n) => (args.includes('--' + n) ? args[args.indexOf('--' + n) + 1] : null);
const root = path.resolve(import.meta.dirname, '..'), port = +(process.env.LW_PORT || 4612), W = 1020, H = 540, only = opt('only')?.split(',').map(Number);
const out = opt('look') ?? fs.mkdtempSync(path.join(os.tmpdir(), 'lw-memories-'));
fs.mkdirSync(out, { recursive: true });
const server = await createServer({ root, configFile: false, base: '/', cacheDir: path.join(os.tmpdir(), 'lw-memories'), logLevel: 'error', server: { port, strictPort: true, hmr: false, watch: null } });
await server.listen();
const b = await chromium.launch({ executablePath: process.env.LW_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: W, height: H } });
page.on('pageerror', (e) => console.log('ERROR', e.stack || e.message));
await page.goto(`http://localhost:${port}/?tier=phone`);
await page.waitForFunction(() => window.__lw?.frames > 1, null, { timeout: 240000 });
await page.evaluate(() => window.__lw.pack());
await page.waitForFunction(() => window.__lw.movie().pack === 'ready', null, { timeout: 240000 });

const take = (n) => page.evaluate(async ([n, W, H]) => {
  const at = (x) => import('/src/' + x + '.ts'), THREE = await import('/@id/three');
  const [cab, act, st, post, photo, bolt, iron, lay, ter, rend, skyM] = await Promise.all(['world/cabin', 'actors/bolt-stage', 'render/stage', 'render/post', 'render/memory-photo', 'actors/bolt', 'world/terrain/iron-map', 'world/layout', 'world/terrain', 'render/renderer', 'world/sky'].map(at));
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  if (n === 1) {
    // the photo of puzzle 1 (puzzles/p1-photo.ts), a little closer and as wide as her screen
    const y = ter.heightAt(lay.VIEW.x, lay.VIEW.z) + 1.5, pos = V(lay.VIEW.x, y, lay.VIEW.z), cam = photo.photoCam;
    photo.placePhotoCam(pos, pos.clone().add(lay.dirAzEl(15, 12)), 42);
    skyM.sky.position.copy(pos);
    rend.aimSunAt(lay.VIEW.x, y, lay.VIEW.z);
    cam.aspect = W / H;
    cam.updateProjectionMatrix();
    return iron.beforeLanding(() => bolt.withoutBolt(() => post.renderPhoto(rend.scene, cam, W, H))).toDataURL('image/png');
  }
  const { cabin, cabinNode } = cab, things = ['Seed_Box', 'Straps_On', 'Tag', 'Harness_On', 'Socket_Cover', 'Charm', 'Door'], extra = new THREE.Group();
  const shade = (g, c, x, y, z) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(c, c, c), side: THREE.DoubleSide })); m.position.set(x, y, z); extra.add(m); return m; };
  cab.showProps(n === 3 ? things.map((x) => (x === 'Harness_On' ? 'Harness_Off' : x)) : things);
  cab.write([]);
  cab.lightLamps([...Array(12).keys()], 0);
  cab.swingCharm(0.2, true);
  cabin.look.amber = 0;
  const berth = cabinNode('Bolt_Berth').position, stand = (x, z, deg, mood, yaw = 0, pitch = 0) => { act.putBolt(cabin.scene, V(x, 0.012, z), (deg * Math.PI) / 180, mood); Object.assign(act.actor.look, { yaw, pitch }); for (let i = 0; i < 40; i++) act.updateActor(0.05); };
  const see = (pos, look, fov, open) => { cab.exposeCabin(open, 0); cab.cabinShot({ pos: V(...pos), at: V(...look), fov }); };
  if (n === 2) {
    stand(berth.x, berth.z, -35, 'happy', 0.12, -0.02);
    see([0.5, 1.6, 0.5], [0.44, 1.36, -0.62], 56, 1.1);
  } else if (n === 3) {
    // the Earth stands in the round window, and he before it
    const { getTexture } = await at('core/models'), g = new THREE.SphereGeometry(1.25, 48, 24), k = [], p = g.attributes.normal;
    for (let i = 0; i < p.count; i++) k.push(...Array(3).fill(0.06 + 2.2 * Math.max(0, 0.75 * p.getX(i) + 0.45 * p.getY(i) - 0.5 * p.getZ(i))));
    g.setAttribute('color', new THREE.Float32BufferAttribute(k, 3));
    const e = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: getTexture('earth'), vertexColors: true, color: new THREE.Color(1.5, 1.5, 1.5) }));
    e.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ alphaMap: getTexture('earthClouds'), transparent: true, opacity: 0.6, vertexColors: true })));
    e.children[0].scale.setScalar(1.01);
    e.position.set(-2.95, 0.95, 12.7);
    extra.add(e);
    stand(-0.36, 1.02, 30, 'calm', 0.05, -0.1);
    see([0.62, 1.86, -0.62], [-0.04, 1.62, 1.5], 36, 1);
  } else if (n === 4) {
    see([0.42, 1.1, 0.52], [1.24, 0.72, 0.12], 45, 1.35);
  } else if (n === 5) {
    // a grey morning: the sea, a hill with grass on it, and someone small under an umbrella, one arm up. From above: no face
    const z = 20, sky = shade(new THREE.PlaneGeometry(60, 40), 0.62, 0, 6, 60);
    sky.geometry.setAttribute('color', new THREE.Float32BufferAttribute([0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 1.25, 1.25, 1.25, 1.25, 1.25, 1.25], 3));
    sky.material.vertexColors = true;
    shade(new THREE.PlaneGeometry(60, 25), 0.3, 0, -10.9, 58);
    const hill = new THREE.Shape(), top = (x) => -1.6 - 0.035 * (x + 0.4) ** 2 - 0.03 * Math.sin(x * 2.1);
    hill.moveTo(-14, -12);
    for (let x = -14; x <= 14; x += 0.06) hill.lineTo(x, top(x) + 0.05 * Math.abs(Math.sin(x * 57.3) * Math.sin(x * 23.1)));
    hill.lineTo(14, -12);
    shade(new THREE.ShapeGeometry(hill), 0.085, 0, 0, z);
    const who = new THREE.Group(), part = (g, c, x, y, d = 0) => { const m = shade(g, c, x, y, d); who.add(m); return m; }, dark = 0.022;
    part(new THREE.CylinderGeometry(0.13, 0.36, 0.95, 14), dark, 0, 0.72); // a raincoat
    for (const x of [-0.12, 0.12]) part(new THREE.CylinderGeometry(0.085, 0.1, 0.36, 8), dark, x, 0.14);
    part(new THREE.SphereGeometry(0.17, 14, 10), dark, 0, 1.32);
    const limb = (a, c, r) => { const p = V(...a), q = V(...c), m = part(new THREE.CylinderGeometry(r, r, p.distanceTo(q), 8), dark, 0, 0); m.position.copy(p).lerp(q, 0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), q.sub(p).normalize()); return m; };
    limb([-0.12, 1.1, 0], [-0.6, 1.3, 0], 0.055);
    limb([-0.58, 1.29, 0], [-0.86, 1.78, 0], 0.052); // it waves
    limb([0.12, 1.08, 0], [0.4, 1.12, 0], 0.055);
    const stick = [V(0.42, 1.0, 0), V(0.24, 2.14, 0)];
    limb(stick[0].toArray(), stick[1].toArray(), 0.02);
    const brolly = new THREE.Group(), N = 8, R = 0.86, pos = [], col = [];
    for (let i = 0; i < N; i++) for (let k = 0; k < 6; k++) for (let j = 0; j < 6; j++) {
      const p = (u, v) => { const a = ((i + v) / N) * 2 * Math.PI, r = R * Math.sin(u * 1.35) / Math.sin(1.35), sag = 1 - 0.1 * u * Math.sin(Math.PI * v); return [Math.sin(a) * r * sag, 0.5 * Math.cos(u * 1.35) - 0.1 + 0.05 * u * Math.sin(Math.PI * v), Math.cos(a) * r * sag]; };
      const [u0, u1, v0, v1] = [k / 6, (k + 1) / 6, j / 6, (j + 1) / 6], c = 0.13 + 0.09 * (i % 2) + 0.07 * Math.cos(((i + 0.5) / N) * 2 * Math.PI + 2.4);
      for (const q of [p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v0), p(u1, v1), p(u0, v1)]) (pos.push(...q), col.push(c, c, c));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const cloth = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    brolly.add(cloth);
    brolly.position.copy(stick[1]);
    brolly.rotation.set(-0.16, 0.2, 0.28);
    who.add(brolly);
    who.scale.setScalar(2.9);
    who.position.set(-0.5, top(-0.5) - 0.05, z - 0.2);
    extra.add(who);
    cab.exposeCabin(1, 0);
    see([0.03, 1.66, 0.74], [-0.02, 1.7, 1.6], 43, 1);
  }
  cabin.scene.add(extra);
  st.stage.now = cabin;
  cabin.camera.aspect = W / H;
  cabin.update(0);
  cab.exposeCabin(cabin.look.exposure, 0);
  const cv = rend.getRenderer().domElement;
  st.drawNow(true);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  c.getContext('2d').drawImage(cv, 0, 0, W, H);
  st.stage.now = null;
  cabin.scene.remove(extra);
  act.returnBolt();
  return c.toDataURL('image/png');
}, [n, W, H]);
for (const n of only ?? [1, 2, 3, 4, 5]) fs.writeFileSync(path.join(out, n + '.png'), Buffer.from((await take(n)).split(',')[1], 'base64'));
await b.close();
await server.close();
if (!only) {
  // all about equally light, so that nothing flashes when one follows the other
  execFileSync('python3', ['-c', `
import sys
from PIL import Image, ImageFilter
d, dest = sys.argv[1:]
w, h = 456, 240
sheet = Image.new('L', (w * 5, h))
for i in range(5):
    im = Image.open(f'{d}/{i + 1}.png').convert('L').resize((w, h), Image.LANCZOS)
    v = sorted(im.getdata()); lo, hi = v[len(v) // 100], v[-len(v) // 200]
    im = im.point([max(0, min(255, round((x - lo) * 255 / max(1, hi - lo)))) for x in range(256)])
    g = 1.0
    for _ in range(12):  # a gamma that brings the mean to 80, or near it
        m = sum(k * n for k, n in enumerate(im.point([round(255 * (x / 255) ** g) for x in range(256)]).histogram())) / (w * h)
        g = max(0.72, g * (m / 80) ** 0.5)
    sheet.paste(im.point([round(255 * (x / 255) ** g) for x in range(256)]), (w * i, 0))
sheet.save(dest, quality=62, optimize=True, progressive=True)
`, out, path.join(root, 'src/assets/textures/memories.jpg')]);
  console.log(fs.statSync(path.join(root, 'src/assets/textures/memories.jpg')).size, 'bytes');
}
