// The cabin set (art/blender/game_cabin.py) has every named thing the movies use, where they expect it, within its budget.
import { describe, expect, it } from 'vitest';
import cabinUrl from '../../src/assets/models/cabin.glb?url&inline';

interface Node { name: string; mesh?: number; translation?: number[]; children?: number[] }
const raw = Uint8Array.from(atob(cabinUrl.slice(cabinUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0));
const j = JSON.parse(new TextDecoder().decode(raw.subarray(20, 20 + new DataView(raw.buffer).getUint32(12, true)))) as {
  nodes: Node[]; meshes: { primitives: { indices: number; material: number }[] }[]; accessors: { count: number }[]; materials: { name: string }[];
};
const node = (n: string): Node => {
  const o = j.nodes.find((x) => x.name === n);
  if (!o) throw new Error(`cabin.glb has no node ${n}`);
  return o;
};
const at = (n: string): number[] => node(n).translation ?? [0, 0, 0];
const ring = Array.from({ length: 12 }, (_, i) => 'Lamp_' + String(i).padStart(2, '0'));

describe('cabin.glb', () => {
  it('has the marks for Bolt, the camera and his hands', () => {
    for (const n of ['Bolt_Berth', 'Bolt_Door', 'Bolt_Hug', 'Bolt_Insert', 'Bolt_Window', 'Buckle', 'Grip_1', 'Grip_2', 'Grip_3', 'Keeper', 'Porthole', 'Socket']) expect(node(n).mesh, n).toBeUndefined();
    expect(at('Bolt_Berth')).toEqual([0.436, 0, -0.623].map((v) => expect.closeTo(v, 2)));
    expect(at('Porthole')).toEqual([0, 1.7, 1.452].map((v) => expect.closeTo(v, 2)));
  });
  it('has twelve lamps in a ring over the room, in order', () => {
    ring.forEach((n, i) => {
      const [x, y, z] = at(n), a = ((15 + 30 * i) * Math.PI) / 180;
      expect(y).toBeCloseTo(3.115, 2);
      expect([x, z]).toEqual([Math.sin(a) * 1.083, Math.cos(a) * 1.083].map((v) => expect.closeTo(v, 1)));
    });
    expect(node('Lamps').mesh).toBeDefined();
  });
  it('has every thing a movie shows, hides or moves', () => {
    for (const n of ['Seed_Box', 'Seed_Box_Lid', 'Straps_On', 'Straps_Off', 'Tag', 'Tag_Written', 'Harness_On', 'Harness_Off', 'Core', 'Core_Glow', 'Socket_Cover', 'Scuff', 'Lifeline', 'Charm', 'Door', 'Door_Wheel', 'Screen', 'Lamp_Red', 'Porthole_Glass'])
      expect(node(n).children?.length, n).toBeGreaterThan(0);
    for (const n of ['Screen_Mesh', 'Lamp_Red_Mesh', 'Cabin_Static']) expect(node(n).mesh, n).toBeDefined();
    expect(at('Seed_Box')).toEqual([1.248, 0.5, 0.131].map((v) => expect.closeTo(v, 2)));
  });
  it('stays within 60 000 triangles and one painted material', () => {
    const tris = j.meshes.reduce((s, m) => s + m.primitives.reduce((t, p) => t + j.accessors[p.indices]!.count / 3, 0), 0);
    expect(tris).toBeLessThan(60000);
    expect(j.materials.map((m) => m.name).sort()).toEqual(['Cabin', 'Core_Glow', 'Glass', 'Lamp', 'Lamp_Red', 'Screen']);
  });
});
