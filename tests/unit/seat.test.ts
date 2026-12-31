import { describe, expect, it } from 'vitest';
import { FIT, PACE, ROOM, SEAT, along, eyeAt, keepIn, offBy, offSeat, onWall, paceRadial, paceRound, place2, polar, sizeOf, viewFov, VIEW, wrap } from '../../src/world/round/plan';
import { CLICK, FALL, LAMPS, Past, bendAt, holeAt, lampAt, outAt, passed, seated, strapAt } from '../../src/world/round/past';
import { GAP } from '../../src/world/round/gap';
import { LAMP_AT, PARTS, PILLAR, cabin } from '../../src/world/round/drawing';
import { depthIn } from '../../src/world/round/shade';
import { ANSWERS, CLICK as WORD, SAY } from '../../src/chapters/ch4/seat/lines';

const range = (a: number, b: number, n = 200): number[] => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
const see = (at: number): number[] => [seated(at), strapAt(at), holeAt(at), bendAt(at), ...Array.from({ length: LAMPS }, (_, i) => lampAt(i, at))];

describe('the round room', () => {
  it('knows places by the way round the lamp and the way from it', () => {
    for (const phi of range(-179, 179, 40)) for (const d of [1.2, 2.75, 3.6]) {
      const p = place2(phi, d), q = polar(p.x, p.z);
      expect(wrap(q.phi - phi)).toBeCloseTo(0, 6);
      expect(q.d).toBeCloseTo(d, 6);
    }
    expect(place2(0, 1).z).toBeCloseTo(-1);
    expect(place2(90, 1).x).toBeCloseTo(1);
  });
  it('keeps him off the lamp and the wall, on his own bearing', () => {
    for (const [phi, d] of [[30, 0.2], [30, 9], [-170, 4], [80, 2]] as const) {
      const p = place2(phi, d), q = polar(...(Object.values(keepIn(p.x, p.z)) as [number, number]));
      expect(q.d).toBeGreaterThanOrEqual(ROOM.near - 1e-6);
      expect(q.d).toBeLessThanOrEqual(ROOM.far + 1e-6);
      expect(wrap(q.phi - phi)).toBeCloseTo(0, 6);
    }
    expect(Number.isFinite(keepIn(0, 0).z)).toBe(true);
  });
  it('makes his shadow larger the nearer he is to the lamp', () => {
    expect(sizeOf(ROOM.far)).toBeCloseTo(1.31, 2);
    expect(sizeOf(ROOM.near)).toBeCloseTo(4.09, 2);
    for (const d of range(ROOM.near, ROOM.far - 0.05, 30)) expect(sizeOf(d)).toBeGreaterThan(sizeOf(d + 0.05));
    expect(onWall(ROOM.lamp, 2)).toBeCloseTo(ROOM.lamp);
  });
  it('lets the wall go by no faster than a person can follow', () => {
    for (const d of range(ROOM.near, ROOM.far, 30)) {
      expect(paceRound(d) / d / (Math.PI / 180)).toBeLessThan(32);
      expect(paceRound(d)).toBeLessThanOrEqual(PACE.round);
      expect(paceRadial(d)).toBeGreaterThan(0.6);
    }
  });
  it('has its eye inside the walls, clear of him and of the lamp, wherever he stands and however it is turned', () => {
    for (const phi of range(-180, 180, 24)) for (const d of range(ROOM.near, ROOM.far, 6)) for (const off of range(-180, 180, 36)) for (const up of [-0.9, 0, 1.5]) {
      const e = eyeAt(phi, d, off, up), c = place2(e.a, e.r), b = place2(phi, d);
      expect(e.r).toBeLessThan(ROOM.R - 0.5);
      expect(e.h).toBeLessThan(ROOM.eaves);
      expect(e.h).toBeGreaterThan(1.4);
      const flat = Math.hypot(c.x - b.x, c.z - b.z);
      if (flat < 0.7) expect(e.h).toBeGreaterThan(2.35); // over his head, never in it
    }
  });
  it('shows the lamp, him and his shadow on every shape of screen', () => {
    expect(viewFov(844 / 390)).toBe(VIEW.fov);
    expect(viewFov(3)).toBe(VIEW.fov);
    const half = (aspect: number): number => Math.tan((viewFov(aspect) * Math.PI) / 360) * aspect;
    for (const [w, h] of [[568, 320], [667, 375], [1280, 720], [1180, 820]] as const) expect(half(w / h)).toBeGreaterThan(half(844 / 390) * 0.9);
    expect(viewFov(1)).toBeLessThanOrEqual(VIEW.most);
  });
});

describe('the past, moved by walking', () => {
  it('is the same moment at the same place, whichever way he came', () => {
    const a = new Past(FALL), b = new Past(FALL);
    b.at = FALL.to;
    for (const phi of [-90, -40, -9, -5, 0, 6, 20]) {
      for (let i = 0; i < 200; i++) { a.step(phi, 0.05); b.step(phi, 0.05); }
      expect(a.at).toBe(b.at);
      expect(see(a.at)).toEqual(see(b.at));
      const was = a.at;
      a.step(phi, 0.05);
      expect(a.at).toBe(was); // he stands, it stands
    }
  });
  it('goes only forwards for whoever only goes on, and never runs past', () => {
    const p = new Past(FALL);
    let was = p.at;
    for (const phi of range(-105, 30, 600)) {
      p.step(phi, 1 / 60);
      expect(p.at).toBeGreaterThanOrEqual(was);
      expect(p.at).toBeLessThanOrEqual(Math.max(FALL.from, Math.min(FALL.to, phi)) + 1e-9);
      was = p.at;
    }
  });
  it('goes out lamp by lamp, the farthest first, and the one over his seat stays', () => {
    for (let n = 2; n < LAMPS; n++) expect(outAt(n)).toBeGreaterThan(outAt(n - 1) + 2);
    expect(outAt(LAMPS - 1)).toBeLessThan(CLICK - 5);
    for (const at of range(FALL.from, FALL.to)) expect(lampAt(0, at)).toBe(1);
    const lit = (at: number): number => Array.from({ length: LAMPS }, (_, i) => lampAt(i, at)).filter((x) => x > 0.5).length;
    expect(lit(FALL.from)).toBe(LAMPS);
    expect(lit(CLICK)).toBe(1);
    const far = LAMP_AT.map(([u]) => Math.abs(u - SEAT.u));
    expect(far[1]).toBeGreaterThan(far[LAMPS - 1]!);
    expect(far[0]).toBeLessThan(0.2);
  });
  it('tells the click once in each direction', () => {
    const p = new Past(FALL), heard: number[] = [];
    for (const phi of [-40, 0, 20, 0, -30, 0]) for (let i = 0; i < 120; i++) { const was = p.step(phi, 0.05), c = passed(CLICK, was, p.at); if (c) heard.push(c); }
    expect(heard).toEqual([1, -1, 1]);
  });
  it('has him in his seat and the pillar whole before the click, and neither after it', () => {
    for (const at of range(FALL.from, CLICK)) { expect(seated(at)).toBe(1); expect(holeAt(at)).toBe(0); expect(strapAt(at)).toBeCloseTo(0); }
    expect(seated(CLICK + 2)).toBe(0);
    expect(holeAt(1)).toBe(1);
    expect(bendAt(-10)).toBeGreaterThan(0.01); // the small creak comes first
    expect(bendAt(FALL.to)).toBeCloseTo(0.3, 2);
  });
  it('stands still wherever his shadow can lie in the hole, also when near enough is wide', () => {
    for (const wide of [false, true]) for (const phi of range(-60, 90, 600)) for (const d of range(ROOM.near, ROOM.far, 12)) if (offBy(phi, d, wide) <= 1) {
      expect(phi).toBeGreaterThan(FALL.to + 1);
      expect(see(Math.max(FALL.from, Math.min(FALL.to, phi)))).toEqual(see(FALL.to));
    }
  });
});

describe('his shadow and the hole', () => {
  it('fits at one place and near it, not elsewhere', () => {
    expect(offBy(FIT.phi, FIT.d)).toBe(0);
    for (const [phi, d] of [[14, 2.95], [25, 2.6], [19.5, 2.35], [19.5, 3.2]] as const) expect(offBy(phi, d)).toBeLessThanOrEqual(1);
    for (const [phi, d] of [[19.5, 1.5], [19.5, 3.6], [5, 2.75], [35, 2.75], [-48.8, 2.75], [180, 2.75]] as const) for (const wide of [false, true]) expect(offBy(phi, d, wide)).toBeGreaterThan(1);
    expect(offBy(11, FIT.d)).toBeGreaterThan(1);
    expect(offBy(11, FIT.d, true)).toBeLessThan(1);
    expect(offSeat(SEAT.phi, FIT.d)).toBeLessThan(0.1);
  });
  it('is as wide a place as a thumb needs', () => {
    const w = range(-10, 60, 1400).filter((phi) => offBy(phi, FIT.d) <= 1), h = range(1, 4, 1400).filter((d) => offBy(FIT.phi, d) <= 1);
    expect((w[w.length - 1]! - w[0]!) * (Math.PI / 180) * FIT.d).toBeGreaterThan(0.6);
    expect(h[h.length - 1]! - h[0]!).toBeGreaterThan(0.8);
  });
  it('has his outline: the round head, the aerial, and an arm on each side', () => {
    const u = GAP.map((p) => p[0]), v = GAP.map((p) => p[1]);
    expect(Math.max(...v)).toBeLessThan(3.25);
    expect(Math.max(...v)).toBeGreaterThan(2.95); // the aerial
    expect(Math.min(...u)).toBeLessThan(-1.4);
    expect(Math.max(...u)).toBeGreaterThan(1.4);
    expect(GAP.length).toBeLessThanOrEqual(90);
    expect(depthIn(0, 1.6)).toBeGreaterThan(0.5);
    for (const side of [-1, 1]) expect(depthIn(side * 1.42, 1.4)).toBeGreaterThan(0); // his hands
    for (const side of [-1, 1]) expect(depthIn(side * 1.3, 2.5)).toBeLessThan(0); // nothing over them
    expect(depthIn(0.6, 2.95)).toBeLessThan(0);
  });
  it('lies whole in the drawing, at the foot of the pillar', () => {
    const { strokes, glows } = cabin();
    for (const s of strokes) { expect(s.part).toBeLessThan(PARTS); expect(s.pts.length).toBeGreaterThan(1); for (const p of s.pts) expect(p.every(Number.isFinite)).toBe(true); }
    expect(glows.every((g) => g.part < PARTS)).toBe(true);
    expect(PILLAR.u).toBeCloseTo(along(FIT.phi));
    expect(depthIn(0, PILLAR.top - 0.3)).toBeLessThan(0); // its head stays
    expect(depthIn(PILLAR.half, 1)).toBeGreaterThan(0);
  });
});

describe('the words', () => {
  it('are the script’s, and none of them names his shadow before he has done it', () => {
    expect(WORD).toBe('カチ');
    for (const t of [...Object.values(SAY), ...ANSWERS]) expect(t).not.toMatch(/影|かげ/);
    expect(ANSWERS).toHaveLength(3);
    expect(SAY.you).toBe('…………あなた、だったの。');
  });
});
