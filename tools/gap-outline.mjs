// The outline of a shadow as a short polygon: triangles on the wall (u, v in m) -> widened by `wide` m -> at most `most` corners.
// Used by tools/seat-gap.mjs; no browser in here.
const S = 80, U = 2.4, V = 3.6; // px per m; the wall from -U..U and 0..V
const W = Math.round(2 * U * S), H = Math.round(V * S);

export function outline(tris, wide = 0.07, most = 90) {
  let m = new Uint8Array(W * H);
  for (let i = 0; i < tris.length; i += 6) {
    const p = [0, 1, 2].map((j) => [(tris[i + 2 * j] + U) * S, tris[i + 2 * j + 1] * S]);
    const x0 = Math.max(0, Math.floor(Math.min(...p.map((q) => q[0])))), x1 = Math.min(W - 1, Math.ceil(Math.max(...p.map((q) => q[0]))));
    const y0 = Math.max(0, Math.floor(Math.min(...p.map((q) => q[1])))), y1 = Math.min(H - 1, Math.ceil(Math.max(...p.map((q) => q[1]))));
    const side = (a, b, x, y) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const a = side(p[0], p[1], x, y), b = side(p[1], p[2], x, y), c = side(p[2], p[0], x, y);
      if ((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0)) m[y * W + x] = 1;
    }
  }
  const grow = (src, r, to) => {
    const o = src.slice(), n = Math.ceil(r);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (src[y * W + x] === to)
      for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if (i * i + j * j <= r * r && x + i >= 0 && x + i < W && y + j >= 0 && y + j < H) o[(y + j) * W + x + i] = to;
    return o;
  };
  // small slits between his parts are closed, then all of it is widened
  m = grow(grow(m, 0.05 * S, 1), 0.05 * S, 0);
  m = grow(m, wide * S, 1);
  // everything that hangs together with his middle, and no holes in it: from outside, what can be reached is outside
  const out = new Uint8Array(W * H), q = [];
  for (let x = 0; x < W; x++) q.push(x + (H - 1) * W);
  for (let y = 0; y < H; y++) q.push(y * W, y * W + W - 1);
  while (q.length) {
    const i = q.pop();
    if (out[i] || m[i]) continue;
    out[i] = 1;
    const x = i % W, y = (i / W) | 0;
    if (x > 0) q.push(i - 1);
    if (x < W - 1) q.push(i + 1);
    if (y > 0) q.push(i - W);
    if (y < H - 1) q.push(i + W);
  }
  // round its edge once
  const at = (x, y) => x >= 0 && x < W && y >= 0 && y < H && !out[y * W + x];
  let sx = -1, sy = -1;
  for (let y = H - 1; y >= 0 && sx < 0; y--) for (let x = 0; x < W; x++) if (at(x, y)) { sx = x; sy = y; break; }
  const D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], pts = [];
  let x = sx, y = sy, d = 6;
  do {
    pts.push([x, y]);
    let k = 0;
    for (; k < 8; k++) { const e = (d + 6 + k) % 8; if (at(x + D[e][0], y + D[e][1])) { x += D[e][0]; y += D[e][1]; d = e; break; } }
    if (k === 8) break;
  } while ((x !== sx || y !== sy) && pts.length < 20000);
  // as few corners as show it
  const thin = (a, eps) => {
    if (a.length < 3) return a;
    const [p, r] = [a[0], a[a.length - 1]], l = Math.hypot(r[0] - p[0], r[1] - p[1]);
    let far = 0, at2 = 0;
    for (let i = 1; i < a.length - 1; i++) {
      const w = l < 1e-6 ? Math.hypot(a[i][0] - p[0], a[i][1] - p[1]) : Math.abs((r[0] - p[0]) * (a[i][1] - p[1]) - (r[1] - p[1]) * (a[i][0] - p[0])) / l;
      if (w > far) (far = w), (at2 = i);
    }
    return far <= eps ? [p, r] : [...thin(a.slice(0, at2 + 1), eps).slice(0, -1), ...thin(a.slice(at2), eps)];
  };
  const half = pts.length >> 1;
  let eps = 0.8, best;
  do best = [...thin(pts.slice(0, half + 1), (eps *= 1.15)).slice(0, -1), ...thin([...pts.slice(half), pts[0]], eps).slice(0, -1)];
  while (best.length > most);
  return best.map(([a, b]) => [+(a / S - U).toFixed(3), +(b / S).toFixed(3)]);
}
