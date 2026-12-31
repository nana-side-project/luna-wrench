// The movie of the workshop: its words letter for letter, its times, the window that says yes, the receiver's clock, and what workshop.glb must hold.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { EYES, NOTCH_VIEW, RADIO, blinkTwice, curve, radioAt } from '../../src/config/yui';
import { NOTCH, holeRing, roundThing } from '../../src/world/notch';
import src from '../../src/story/movies/e-yui.ts?raw';
import script from '../../docs/design/story-script.md?raw';
import css from '../../src/styles/main.css?raw';
import workshopUrl from '../../src/assets/models/workshop.glb?url&inline';

/** The twelve lines, as the script has them between 「…」. */
const WORDS = [
  '……いた。', '……あ。目、あいた。', '見える？ わたしの手。', 'ボ、ル、ト。……はじめまして。わたしは、ユイ。', 'これはね、となりの船が——ザザ……', 'この村で生まれた子は、6人。……だから、あなたは、7番目の子。',
  'この音ね、月から届くの。……だれか、いるのかな。', 'これは、わたしのお守り。困ったら、たたいてごらん。……だいたい、直るから。', '暗いところは、こわい？', 'これで、暗くても、ちゃんと帰ってこられる。', '……おやすみ、ボルト。', '次に目がさめたときも、ちゃんと、だれかいるからね。',
];

const raw = Uint8Array.from(atob(workshopUrl.slice(workshopUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0));
const j = JSON.parse(new TextDecoder().decode(raw.subarray(20, 20 + new DataView(raw.buffer).getUint32(12, true)))) as {
  nodes: { name: string }[]; meshes: { primitives: { indices: number }[] }[]; accessors: { count: number }[]; materials: { name: string }[];
};

describe('the words of the movie', () => {
  it('are the twelve lines of the script, in its order and to the letter', () => {
    const said = [...src.matchAll(/^  lines: (\[.*\]),$/gm)].flatMap((m) => [...m[1]!.matchAll(/'([^']+)'/g)].map((x) => x[1]!));
    expect(said).toEqual(WORDS);
    for (const w of WORDS) expect(script, w).toContain(`「${w}」`);
    expect(src).toContain("const TITLE = 'BOLT-7 記録 #0001'");
  });
  it('belong to chapter 2', () => expect(src).toContain("yui: Movie = { id: 'c2-yui', chapter: 2, after: 0, title: 'ユイの工房', body }"));
  it('have the title gone before the first picture', () => {
    const hold = +/darkWord\(null\);\s+await q\.hold\((\d+)\)/.exec(src)![1]!, fade = +/^\.mv-word\{.*transition:opacity ([\d.]+)s/m.exec(css)![1]!;
    expect(hold).toBeGreaterThanOrEqual(fade * 1000);
  });
  it('fill 96 seconds without a gap', () => {
    let t = 3;
    for (const [, at, secs] of src.matchAll(/ at: ([\d.]+), secs: ([\d.]+),/g)) {
      expect(+at!).toBeCloseTo(t, 5);
      t += +secs!;
    }
    expect(t).toBeCloseTo(96, 5);
  });
});

describe('light that speaks', () => {
  it('the window comes on twice: hesitantly, then at once', () => {
    const k = Array.from({ length: 340 }, (_, i) => curve(blinkTwice, i / 100)), lit = k.map((v) => v > 0.75), on = lit.filter((v, i) => v && !lit[i - 1]).length, dark = k.map((v) => v < 0.02), out = dark.filter((v, i) => v && !dark[i - 1]).length;
    expect(on).toBe(2);
    expect(out).toBe(3); // before, between, after
    expect(k.at(-1)).toBe(0);
  });
  it('the receiver flashes once in two seconds and is dark between', () => {
    expect([radioAt(0), radioAt(RADIO.up), radioAt(1000), radioAt(RADIO.every + RADIO.up), radioAt(-RADIO.every + RADIO.up)]).toEqual([0, 1, 0, 1, 1]);
  });
});

/** What is seen of a turned shape from in front: how far it reaches at an angle (degrees clockwise from the top). */
function reach(g: THREE.Object3D, deg: number, how: (...r: number[]) => number): number {
  g.updateMatrixWorld(true);
  const r: number[] = [], v = new THREE.Vector3();
  g.traverse((o) => {
    const p = (o as THREE.Mesh).geometry?.attributes.position;
    for (let i = 0; p && i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      const a = (THREE.MathUtils.radToDeg(Math.atan2(v.x, v.y)) + 360) % 360;
      if (Math.abs(a - deg) < 5 && v.z > -0.02) r.push(Math.hypot(v.x, v.y));
    }
  });
  return how(...r);
}
describe('the round thing and the hole', () => {
  it('have the one notch at the same angle, and one goes into the other', () => {
    const thing = roundThing().group, hole = holeRing(), round = reach(thing, 200, Math.max);
    const lip = (deg: number): number => reach(hole.children[1]!, deg, Math.max);
    expect(reach(thing, NOTCH.at, Math.max)).toBeLessThan(round * 0.72);
    expect(lip(NOTCH.at)).toBeGreaterThan(lip(200) * 1.2);
    expect(lip(200)).toBeGreaterThan(round);
    expect(lip(200)).toBeLessThan(round * 1.1);
  });
  it('are seen from places that make them equally wide', () => {
    expect((reach(roundThing().group, 200, Math.max) / NOTCH_VIEW.chest) / reach(holeRing().children[1]!, 200, Math.max)).toBeCloseTo(1, 1);
  });
});

describe('workshop.glb', () => {
  it('has everything the movie shows or moves', () => {
    const names = new Set(j.nodes.map((n) => n.name));
    for (const n of ['Yui', 'Yui_Arm', 'Yui_Hand', 'YuiH_Shoulder', 'YuiH_Elbow', 'YuiH_Wrist', 'YuiH_Thumb3', 'YuiH_Little1', 'Yui_ArmL', 'Yui_Head', 'Yui_Spine', 'Mark_7_Mesh', 'Soot_Mesh', 'Pencil', 'Rag', 'Wrench', 'Hand_Mirror', 'Lantern', 'Chest', 'Chest_Lid', 'Chest_Bars', 'Core_Live', 'Radio_Lamp', 'Out_Ship_Window', 'Cloth_Closed', 'Light_Ceiling', 'Light_Stove'])
      expect(names.has(n), n).toBe(true);
  });
  it('stays within 70 000 triangles', () => {
    expect(j.meshes.reduce((s, m) => s + m.primitives.reduce((t, p) => t + j.accessors[p.indices]!.count / 3, 0), 0)).toBeLessThan(70000);
  });
  it('no eye of his is lower than the floor or outside the room, but for the heap', () => {
    for (const [n, e] of Object.entries(EYES)) if (n !== 'heap') expect(Math.max(Math.abs(e.pos[0]) - 4, Math.abs(e.pos[2]) - 3, 0.5 - e.pos[1]), n).toBeLessThan(0);
  });
});
