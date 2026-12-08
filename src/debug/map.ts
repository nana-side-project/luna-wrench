// The debug world map (`__lw.map()`, docs/design/chapter2.md Appendix C): a top-down PNG of the ground with the
// things the chapter-2 tests talk about drawn over it, north up, 2 px per metre by default:
//   shaded heights; the sun's shade at the chapter's time (blue) and permanent shadow (violet: the chapter-1 zones and,
//   in the crater, ground no sun reaches from tau 0 to 0.8); comms shapes (the rocket's disc, relay 1's wedge from the
//   hill top, relay 2's disc from its example spot); where relay 1 sees both its targets (yellow) and where relay 2
//   may stand (green); ice, platforms, colliders, old tracks, anchors; a 50 m grid labelled in W(x, n).
// Debug only (labels are English on purpose). Reads area data directly; renders on demand, never per frame.
import { COMMS, CH2, RELAY } from '../config/tuning';
import { ANCHORS, COLLIDERS, ICE, PLATFORMS, PROPS, RELAY_HILL, TRACKS, F, relay1Wedge, relay2Disc, relay2Valid, relayTargets, BAKE_BOXES } from '../areas/south';
import { losHit, losTest } from '../game/los';
import { Wp, type CommsShape, type GP } from '../world/macro';
import { SHADOWZ } from '../world/layout';
import { getFeature, heightAt } from '../world/terrain';
import { horizonAt, loadBake, sunVisAt } from '../world/terrain/bake';
import type { CraterFeature } from '../world/terrain/features';
import { sunAzEl } from '../world/terrain/sun';

export type MapLayer = 'height' | 'shade' | 'permanent' | 'comms' | 'relay' | 'ice' | 'platforms' | 'colliders' | 'tracks' | 'anchors' | 'grid' | 'legend';
export const MAP_LAYERS: readonly MapLayer[] = ['height', 'shade', 'permanent', 'comms', 'relay', 'ice', 'platforms', 'colliders', 'tracks', 'anchors', 'grid', 'legend'];

export interface MapOpts {
  /** world box (x east, z south); the default covers the rocket, the relay hill, the valley and the crater */
  x0?: number;
  z0?: number;
  x1?: number;
  z1?: number;
  /** pixels per metre (default 2) */
  ppm?: number;
  /** time of day for the 'shade' layer (default the chapter's) */
  tau?: number;
  layers?: readonly MapLayer[];
}

const DEFAULT = { x0: -130, z0: -20, x1: 70, z1: 330, ppm: 2 };

/** Render the map onto a new canvas (waits for the baked light data). */
export async function renderMap(o: MapOpts = {}): Promise<HTMLCanvasElement> {
  await loadBake();
  const x0 = o.x0 ?? DEFAULT.x0, z0 = o.z0 ?? DEFAULT.z0, x1 = o.x1 ?? DEFAULT.x1, z1 = o.z1 ?? DEFAULT.z1, ppm = o.ppm ?? DEFAULT.ppm;
  const tau = o.tau ?? CH2.tau, on = new Set<MapLayer>(o.layers ?? MAP_LAYERS);
  const W = Math.round((x1 - x0) * ppm), H = Math.round((z1 - z0) * ppm);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  if (!g) return cv;
  const px = (x: number): number => (x - x0) * ppm, py = (z: number): number => (z - z0) * ppm;

  /* ---- ground: elevation ramp x hillshade, shade and permanent shadow tints ---- */
  const img = g.createImageData(W, H), d = img.data, m = 1 / ppm;
  const hs = new Float32Array((W + 1) * (H + 1));
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) hs[j * (W + 1) + i] = heightAt(x0 + i * m, z0 + j * m);
  const sun = sunAzEl(tau), crater = BAKE_BOXES[0];
  const taus: { az: number; el: number }[] = [];
  for (let t = 0; t <= 0.8001; t += 0.05) taus.push(sunAzEl(t));
  // light from the north-west, 45 deg up (x east, z south): (-1, 1, -1) normalised
  const lx = -0.5, ly = Math.SQRT1_2, lz = -0.5;
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const k = j * (W + 1) + i, h = hs[k], dx = (hs[k + 1] - h) * ppm, dz = (hs[k + W + 1] - h) * ppm;
      const n = 1 / Math.hypot(dx, 1, dz), lit = Math.max(0, (-dx * lx + ly - dz * lz) * n);
      const e = Math.min(1, Math.max(0, (h + 16) / 60));
      let r = 70 + 150 * e, gg = 66 + 140 * e, b = 60 + 120 * e;
      const s = on.has('height') ? 0.35 + 0.75 * lit : 1;
      r *= s;
      gg *= s;
      b *= s;
      const x = x0 + (i + 0.5) * m, z = z0 + (j + 0.5) * m;
      let tint = 0, tr = 0, tg = 0, tb = 0;
      if (on.has('permanent')) {
        let perm = SHADOWZ.some((q) => Math.hypot(x - q.x, z - q.z) < q.r * 0.75);
        if (!perm && x >= crater.x0 && x <= crater.x1 && z >= crater.z0 && z <= crater.z1) {
          perm = true;
          for (const t of taus) {
            if (t.el < -1) continue;
            const hz = horizonAt(x, z, t.az);
            if (!(hz === hz) || hz < t.el + 1) {
              perm = false;
              break;
            }
          }
        }
        if (perm) {
          tint = 0.5;
          tr = 90;
          tg = 40;
          tb = 150;
        }
      }
      if (!tint && on.has('shade') && sun.el > -1 && sunVisAt(x, z, tau) < 0.5) {
        tint = 0.45;
        tr = 20;
        tg = 40;
        tb = 110;
      }
      const o4 = (j * W + i) * 4;
      d[o4] = r + (tr - r) * tint;
      d[o4 + 1] = gg + (tg - gg) * tint;
      d[o4 + 2] = b + (tb - b) * tint;
      d[o4 + 3] = 255;
    }
  g.putImageData(img, 0, 0);

  /* ---- grid ---- */
  if (on.has('grid')) {
    g.strokeStyle = 'rgba(255,255,255,0.12)';
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.font = '9px monospace';
    g.lineWidth = 1;
    for (let x = Math.ceil(x0 / 50) * 50; x <= x1; x += 50) {
      g.beginPath();
      g.moveTo(px(x) + 0.5, 0);
      g.lineTo(px(x) + 0.5, H);
      g.stroke();
      g.fillText(`x${x}`, px(x) + 2, H - 4);
    }
    for (let z = Math.ceil(z0 / 50) * 50; z <= z1; z += 50) {
      g.beginPath();
      g.moveTo(0, py(z) + 0.5);
      g.lineTo(W, py(z) + 0.5);
      g.stroke();
      g.fillText(`n${-z}`, 2, py(z) - 2);
    }
  }

  /* ---- comms shapes ---- */
  const shape = (s: CommsShape, stroke: string, fill: string): void => {
    g.beginPath();
    if (s.shape === 'disc') g.arc(px(s.x), py(s.z), s.r * ppm, 0, Math.PI * 2);
    else {
      const a0 = ((s.axisDeg - s.halfDeg - 90) * Math.PI) / 180, a1 = ((s.axisDeg + s.halfDeg - 90) * Math.PI) / 180;
      g.moveTo(px(s.x), py(s.z));
      g.arc(px(s.x), py(s.z), s.r * ppm, a0, a1);
      g.closePath();
    }
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = stroke;
    g.lineWidth = 1.5;
    g.stroke();
  };
  if (on.has('comms')) {
    shape({ shape: 'disc', x: 0, z: 0, r: COMMS.rocket }, 'rgba(120,220,255,0.9)', 'rgba(120,220,255,0.05)');
    shape(relay1Wedge(RELAY_HILL.x, RELAY_HILL.z, COMMS.relay1.r, COMMS.relay1.halfDeg, Wp(COMMS.relay1.aimX, COMMS.relay1.aimN)), 'rgba(255,210,90,0.9)', 'rgba(255,210,90,0.05)');
    shape(relay2Disc(PROPS.relay2Example.x, PROPS.relay2Example.z, COMMS.relay2), 'rgba(140,255,140,0.9)', 'rgba(140,255,140,0.05)');
  }

  /* ---- relay sites ---- */
  if (on.has('relay')) {
    const { beacon, pin } = relayTargets(heightAt, RELAY.beaconUp, RELAY.pinUp), hit = losHit();
    g.fillStyle = 'rgba(255,230,60,0.85)';
    for (let x = RELAY_HILL.x - 24; x <= RELAY_HILL.x + 24; x++)
      for (let z = RELAY_HILL.z - 24; z <= RELAY_HILL.z + 24; z++) {
        const cx = x + 0.5, cz = z + 0.5, y = heightAt(cx, cz) + RELAY.headH;
        if (losTest(cx, y, cz, beacon.x, beacon.y, beacon.z, hit).clear && losTest(cx, y, cz, pin.x, pin.y, pin.z, hit).clear) g.fillRect(px(x), py(z), ppm, ppm);
      }
    const c = getFeature<CraterFeature>('south.crater');
    if (c) {
      g.fillStyle = 'rgba(90,255,120,0.6)';
      for (let u = -30; u <= 30; u++)
        for (let v = 10; v <= 30; v++) {
          const p = F.L(u, v);
          if (relay2Valid(p.x, p.z, heightAt, c.rimAt)) g.fillRect(px(p.x - 0.5), py(p.z - 0.5), ppm, ppm);
        }
    }
    g.strokeStyle = 'rgba(255,255,255,0.6)';
    g.setLineDash([4, 3]);
    for (const t of [beacon, pin]) {
      g.beginPath();
      g.moveTo(px(RELAY_HILL.x), py(RELAY_HILL.z));
      g.lineTo(px(t.x), py(t.z));
      g.stroke();
    }
    g.setLineDash([]);
  }

  /* ---- ice, platforms, colliders, tracks ---- */
  const poly = (pts: readonly GP[], stroke: string, fill: string): void => {
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(px(p.x), py(p.z)) : g.moveTo(px(p.x), py(p.z))));
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = stroke;
    g.lineWidth = 1;
    g.stroke();
  };
  if (on.has('ice')) for (const p of ICE) poly(p.pts, 'rgba(190,240,255,0.95)', 'rgba(190,240,255,0.35)');
  if (on.has('platforms'))
    for (const p of PLATFORMS) {
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw), pts: GP[] = [];
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pts.push({ x: p.cx + a * p.hx * c + b * p.hz * s, z: p.cz - a * p.hx * s + b * p.hz * c });
      poly(pts, 'rgba(255,150,60,1)', 'rgba(255,150,60,0.45)');
    }
  if (on.has('colliders'))
    for (const c of COLLIDERS) {
      g.strokeStyle = 'rgba(255,90,90,0.9)';
      g.lineWidth = 1;
      g.beginPath();
      if (c.kind === 'circle') g.arc(px(c.x), py(c.z), c.r * ppm, 0, Math.PI * 2);
      else {
        g.lineWidth = c.r * 2 * ppm;
        g.strokeStyle = 'rgba(255,90,90,0.35)';
        g.lineCap = 'round';
        g.moveTo(px(c.ax), py(c.az));
        g.lineTo(px(c.bx), py(c.bz));
      }
      g.stroke();
      g.lineCap = 'butt';
    }
  if (on.has('tracks'))
    for (const t of TRACKS) {
      g.strokeStyle = t.style === 'rover3' ? 'rgba(200,160,255,0.9)' : t.contrast < 1 ? 'rgba(255,255,255,0.35)' : t.id === 'out' ? 'rgba(255,255,255,0.9)' : 'rgba(255,200,200,0.8)';
      g.lineWidth = 1;
      g.setLineDash(t.id === 'back' ? [3, 2] : []);
      g.beginPath();
      t.pts.forEach((p, i) => (i ? g.lineTo(px(p.x), py(p.z)) : g.moveTo(px(p.x), py(p.z))));
      g.stroke();
    }
  g.setLineDash([]);

  /* ---- anchors ---- */
  if (on.has('anchors')) {
    g.font = '9px sans-serif';
    for (const [name, p] of Object.entries(ANCHORS) as [string, GP][]) {
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(px(p.x), py(p.z), 2, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.fillText(name, px(p.x) + 3, py(p.z) - 2);
    }
    g.fillStyle = '#f44';
    g.beginPath();
    g.arc(px(0), py(0), 3, 0, Math.PI * 2);
    g.fill();
    g.fillText('rocket', px(0) + 4, py(0) - 3);
  }

  /* ---- legend ---- */
  if (on.has('legend')) {
    const rows: [string, string][] = [
      ['rgba(20,40,110,0.9)', `shade at tau ${tau.toFixed(2)}`],
      ['rgba(90,40,150,0.9)', 'permanent shadow'],
      ['rgba(120,220,255,0.9)', 'rocket comms 128 m'],
      ['rgba(255,210,90,0.9)', 'relay 1 wedge (hill top)'],
      ['rgba(140,255,140,0.9)', 'relay 2 disc (example)'],
      ['rgba(255,230,60,0.9)', 'relay 1 sees both'],
      ['rgba(90,255,120,0.9)', 'relay 2 may stand'],
      ['rgba(255,150,60,1)', 'platforms L1-L3'],
      ['rgba(190,240,255,1)', 'ice'],
    ];
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.fillRect(4, 4, 150, rows.length * 12 + 6);
    g.font = '9px sans-serif';
    rows.forEach(([c, t], i) => {
      g.fillStyle = c;
      g.fillRect(8, 9 + i * 12, 8, 8);
      g.fillStyle = '#ddd';
      g.fillText(t, 20, 16 + i * 12);
    });
  }
  return cv;
}

/** The map as a PNG data URL. */
export async function mapDataURL(o: MapOpts = {}): Promise<string> {
  return (await renderMap(o)).toDataURL('image/png');
}
