// Takes the pictures that go through Mira while she loses them (movie B, src/world/memory-loss.ts) with the game's own models and light, and
// writes them side by side, grey, into src/assets/textures/memories.jpg; the amber is put on when they are shown. Run it again when a model in them changes.
//   node tools/memory-pictures.mjs [--look <folder>: also each in colour] [--only 1,5]
// The heap and the one who waves (picture 5) are painted only here, after the picture of that morning in the plan of chapter 2.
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
    see([0.62, 1.84, 0.02], [-0.02, 1.56, 1.5], 50, 1);
  } else if (n === 4) {
    see([0.42, 1.1, 0.52], [1.24, 0.72, 0.12], 45, 1.35);
  } else if (n === 5) {
    // a grey morning: the sea, an old lighthouse, a heap of scrap, and on it someone small with an umbrella, one arm up. From above: no face.
    // Painted flat, as far things in the rain are
    const c = document.createElement('canvas'), g = c.getContext('2d'), K = 1200, grey = (v) => `rgb(${v},${v},${v})`;
    c.width = c.height = K;
    let seed = 7;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const sky = g.createLinearGradient(0, 0, 0, 640);
    sky.addColorStop(0, grey(168));
    sky.addColorStop(1, grey(236));
    g.fillStyle = sky;
    g.fillRect(0, 0, K, K);
    g.filter = 'blur(16px)';
    for (let i = 0; i < 34; i++) {
      g.fillStyle = `rgba(110,110,110,${0.05 + 0.09 * r()})`;
      g.beginPath();
      g.ellipse(K * r(), 60 + 380 * r(), 90 + 200 * r(), 10 + 20 * r(), 0.1 * (r() - 0.5), 0, 7);
      g.fill();
    }
    g.filter = 'none';
    const sea = g.createLinearGradient(0, 640, 0, 1000);
    sea.addColorStop(0, grey(186));
    sea.addColorStop(1, grey(120));
    g.fillStyle = sea;
    g.fillRect(0, 640, K, K);
    for (let i = 0; i < 70; i++) {
      const y = 646 + 300 * r() ** 1.6;
      g.fillStyle = `rgba(${r() < 0.5 ? '225,225,225' : '95,95,95'},0.22)`;
      g.fillRect(K * r(), y, 20 + (y - 600) * 0.5 * r(), 1 + (y - 640) * 0.012);
    }
    // far off: a headland, its lighthouse out
    g.fillStyle = grey(150);
    const shape = (...q) => { g.beginPath(); g.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 4) g.quadraticCurveTo(q[i], q[i + 1], q[i + 2], q[i + 3]); g.fill(); };
    const poly = (...q) => { g.beginPath(); for (let i = 0; i < q.length; i += 2) g.lineTo(q[i], q[i + 1]); g.closePath(); g.fill(); };
    shape(730, 642, 850, 604, 960, 612, 1080, 620, 1200, 642);
    poly(868, 616, 874, 518, 892, 518, 898, 616);
    g.fillRect(868, 510, 30, 7);
    poly(873, 510, 873, 494, 883, 484, 893, 494, 893, 510);
    // the heap
    const ink = grey(26), top = (x) => 806 + 175 * (1 - Math.exp(-(((x - 560) / 260) ** 2))) + 0.1 * Math.abs(x - 560) + 4 * Math.sin(x * 0.05);
    g.fillStyle = grey(44);
    g.beginPath();
    g.moveTo(0, K);
    for (let x = 0; x <= K; x += 4) g.lineTo(x, top(x));
    g.lineTo(K, K);
    g.fill();
    for (let i = 0; i < 90; i++) {
      const x = 120 + 940 * r(), low = r() ** 2 * 170, w = 10 + 30 * r(), h = 5 + 11 * r();
      if (Math.abs(x - 560) < 60 && low < 24) continue;
      g.save();
      g.translate(x, top(x) + low);
      g.rotate(2.4 * (r() - 0.5));
      g.fillStyle = grey(18 + 58 * r());
      g.fillRect(-w / 2, -h / 2, w, h);
      g.restore();
    }
    // she: boots, a coat that the wind takes, hair to the collar, a sleeve and a hand that waves
    g.fillStyle = g.strokeStyle = ink;
    g.lineCap = g.lineJoin = 'round';
    const line = (w, ...q) => { g.lineWidth = w; g.beginPath(); g.moveTo(q[0], q[1]); g.quadraticCurveTo(q[2], q[3], q[4], q[5]); g.stroke(); };
    line(17, 547, 752, 545, 775, 545, 800), line(17, 575, 752, 578, 775, 579, 800), line(12, 541, 803, 536, 804, 532, 805), line(12, 581, 803, 587, 804, 591, 805);
    shape(541, 596, 560, 586, 581, 596, 590, 640, 588, 668, 594, 720, 616, 760, 580, 772, 548, 765, 530, 766, 514, 757, 530, 715, 534, 668, 530, 630, 541, 596);
    g.beginPath();
    g.ellipse(561, 556, 23, 26, 0, 0, 7); // her hair, blown to one side
    g.fill();
    shape(539, 550, 532, 578, 541, 592, 560, 598, 582, 590, 600, 586, 606, 574, 592, 572, 583, 548);
    line(17, 578, 606, 610, 604, 630, 574), line(14, 630, 574, 646, 548, 650, 520); // it waves
    g.beginPath();
    g.ellipse(652, 506, 8.5, 10, 0.2, 0, 7);
    g.fill();
    for (const [x, y] of [[640, 492], [648, 486], [657, 486], [665, 491], [666, 507]]) line(4.6, 652, 506, 652, 504, x, y);
    line(17, 545, 606, 518, 616, 500, 588), line(15, 500, 588, 494, 576, 490, 562); // and the umbrella, held up into the wind
    line(5, 497, 590, 482, 520, 462, 440);
    g.save();
    g.translate(464, 446);
    g.rotate(-0.24);
    const R = 142, ribs = [-1, -0.62, -0.16, 0.34, 0.76, 1];
    for (let i = 0; i < 5; i++) {
      const [a, z] = [ribs[i] * R, ribs[i + 1] * R], y = (x) => 6 - 12 * (1 - (x / R) ** 2);
      g.fillStyle = grey([92, 122, 104, 84, 66][i]);
      g.beginPath();
      g.moveTo(0, -84);
      g.bezierCurveTo(a * 0.55, -84, a * 0.96, -50, a, y(a));
      g.quadraticCurveTo((a + z) / 2, y((a + z) / 2) - 15, z, y(z));
      g.bezierCurveTo(z * 0.96, -50, z * 0.55, -84, 0, -84);
      g.fill();
    }
    g.fillStyle = ink;
    g.fillRect(-2.5, -98, 5, 16);
    g.restore();
    // thin rain
    g.strokeStyle = 'rgba(250,250,250,.3)';
    for (let i = 0; i < 150; i++) {
      const x = K * r(), y = 1000 * r(), l = 14 + 26 * r();
      line(1.4, x, y, x - l * 0.04, y + l / 2, x - l * 0.08, y + l);
    }
    const view = shade(new THREE.PlaneGeometry(19, 19), 1, -0.9, 1.9, 20), map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    view.material.map = map;
    view.rotation.y = Math.PI;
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
