// Bolt's procedural animation (actors/bolt-anim.ts), the parts that can be checked without a picture: the IK reaches,
// nothing becomes NaN, bones keep their length, knees bend forward, and a planted boot does not slide.
import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BoltAnim, FORE, JOINTS, SHIN, THIGH, UPPER, cadence, contact, duty, strokeOf, twoBone, type BoltInput, type Pose } from '../../src/actors/bolt-anim';

const flat = (): number => 0;
const hills = (x: number, z: number): number => 0.35 * (Math.sin(x * 0.9) + Math.cos(z * 1.1 + 1));
const start = (h: (x: number, z: number) => number): BoltInput => ({
  dt: 1 / 60, t: 0, x: 0, y: h(0, 0), z: 0, face: 0, vx: 0, vz: 0, vy: 0, ground: true, lie: 0, wait: 0, stumble: 0, tilt: 0,
  strike: null, dig: false, weld: false, carry: false, reveal: false, look: null, blink: false, heave: null, throw: null, give: false, load: 0, glad: false,
});
const pose = (): Pose => ({ p: new Vector3(), q: new Quaternion() });

/** Moves the input the way actors/controller.ts moves Bolt. */
function drive(i: BoltInput, h: (x: number, z: number) => number, speed: number, dir: number, jump = false): void {
  const a = Math.min(1, (i.ground ? 16 : 4.5) * i.dt);
  i.t += i.dt;
  i.vx += (Math.sin(dir) * speed - i.vx) * a;
  i.vz += (Math.cos(dir) * speed - i.vz) * a;
  i.x += i.vx * i.dt;
  i.z += i.vz * i.dt;
  i.face += (dir - i.face) * Math.min(1, 16 * i.dt);
  const g = h(i.x, i.z);
  if (i.ground) {
    i.y = g;
    if (jump) {
      i.ground = false;
      i.vy = 2.7;
    }
  } else {
    i.vy -= (i.vy > 0 ? 1.62 : 2.5) * i.dt;
    i.y += i.vy * i.dt;
    if (i.y <= g) {
      i.y = g;
      i.vy = 0;
      i.ground = true;
    }
  }
}
const finite = (A: BoltAnim): boolean =>
  JOINTS.every((n) => {
    const { p, q } = A.joints[n];
    return [p.x, p.y, p.z, q.x, q.y, q.z, q.w].every(Number.isFinite) && Math.abs(q.length() - 1) < 1e-3;
  });

/** World position of a point of the sole, from the pose of the foot joint. */
function sole(A: BoltAnim, i: BoltInput, k: 0 | 1, z: number): Vector3 {
  const j = k === 0 ? A.joints.FootL : A.joints.FootR;
  return new Vector3(0, -0.135, z).applyQuaternion(j.q).add(j.p).applyAxisAngle(new Vector3(0, 1, 0), i.face).add(new Vector3(i.x, i.y, i.z));
}

describe('a dig in pale soil', () => {
  it('is two strokes, the second shorter, and his hand follows without a jump', () => {
    const far: number[] = [], i = { ...start(flat), dig: true, stroke: 0 }, A = new BoltAnim(flat);
    let was: Vector3 | null = null, jump = 0;
    for (let n = 0; n <= 51; n++) {
      i.t += i.dt;
      i.stroke = n / 51;
      A.update(i);
      const hand = A.joints.HandR.p.clone();
      if (n > 12 && was) jump = Math.max(jump, hand.distanceTo(was));
      was = hand;
      far.push(strokeOf(i.stroke).reach);
    }
    const tops = far.filter((r, n) => n && n < 51 && r > far[n - 1]! && r >= far[n + 1]!);
    expect(tops.length).toBe(2);
    expect(tops[1]).toBeLessThan(tops[0]! * 0.8);
    expect(jump).toBeLessThan(0.16); // m in a sixtieth of a second
    expect(finite(A)).toBe(true);
  });
});

describe('two-bone IK', () => {
  it('reaches every target in range, with bones of constant length', () => {
    const mid = pose(), up = pose(), end = new Vector3(), root = new Vector3(0.2, 0.6, 0);
    for (let n = 0; n < 400; n++) {
      const d = 0.08 + 0.4 * ((n * 0.618) % 1), a = n * 1.7, b = n * 0.9;
      const t = new Vector3(Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)).multiplyScalar(d).add(root);
      twoBone(root, t, THIGH, SHIN, new Vector3(1, 0, 0), 1, mid, up, end);
      expect(end.distanceTo(t)).toBeLessThan(1e-3);
      expect(mid.p.distanceTo(root)).toBeCloseTo(THIGH, 4);
      expect(mid.p.distanceTo(end)).toBeCloseTo(SHIN, 4);
      // the rotations agree with the positions
      expect(new Vector3(0, -THIGH, 0).applyQuaternion(up.q).add(root).distanceTo(mid.p)).toBeLessThan(1e-3);
      expect(new Vector3(0, -SHIN, 0).applyQuaternion(mid.q).add(mid.p).distanceTo(end)).toBeLessThan(1e-3);
    }
  });
  it('stretches toward a target out of reach, and survives a target on the root', () => {
    const mid = pose(), up = pose(), end = new Vector3(), root = new Vector3(0, 1, 0);
    twoBone(root, new Vector3(0, -5, 0), UPPER, FORE, new Vector3(1, 0, 0), -1, mid, up, end);
    expect(end.y).toBeCloseTo(1 - UPPER - FORE, 2);
    twoBone(root, root.clone(), UPPER, FORE, new Vector3(0, 1, 0), -1, mid, up, end);
    expect([...end.toArray(), ...mid.q.toArray(), ...up.q.toArray()].every(Number.isFinite)).toBe(true);
  });
  it('bends knees forward and elbows backward', () => {
    const mid = pose(), up = pose(), end = new Vector3(), root = new Vector3(0, 0.6, 0), x = new Vector3(1, 0, 0);
    twoBone(root, new Vector3(0, 0.2, 0), THIGH, SHIN, x, 1, mid, up, end);
    expect(mid.p.z).toBeGreaterThan(0.05);
    twoBone(root, new Vector3(0, 0.2, 0), UPPER, FORE, x, -1, mid, up, end);
    expect(mid.p.z).toBeLessThan(-0.05);
  });
});

describe('gait', () => {
  it('walks slowly and runs with flight at full speed', () => {
    expect(duty(0.6)).toBeGreaterThan(0.5);
    expect(duty(7.8)).toBeLessThan(0.25);
    for (let v = 0.4; v < 8; v += 0.2) {
      expect(contact(v)).toBeLessThan(0.65); // within the reach of his legs
      expect(cadence(v)).toBeLessThan(3.2);
    }
  });

  for (const [name, h] of [['flat ground', flat], ['hills', hills]] as const)
    for (const fps of [60, 30])
      for (const speed of [1.2, 3, 6.24, 7.8])
        it(`planted boots do not slide: ${speed} m/s, ${name}, ${fps} fps`, () => {
          const A = new BoltAnim(h), i = start(h);
          i.dt = 1 / fps;
          let steps = 0, slid = 0, frames = 0;
          A.onStep = () => steps++;
          const was: (Vector3 | null)[] = [null, null], edge = [0, 0];
          for (let n = 0; n < 5 * fps; n++) {
            drive(i, h, speed, n > 3 * fps ? 0.9 : 0);
            A.update(i);
            for (const k of [0, 1] as const) {
              const f = A.feet[k];
              if (!f.down) {
                was[k] = null;
                continue;
              }
              // the boot turns about its toe or heel edge: that edge is the point in contact
              const z = f.pitch > 0 ? 0.24 : -0.17, last = was[k];
              if (last && edge[k] === z) {
                const now = sole(A, i, k, z);
                slid = Math.max(slid, Math.hypot(now.x - last.x, now.z - last.z) * fps);
                frames++;
              }
              was[k] = sole(A, i, k, z);
              edge[k] = z;
            }
          }
          expect(steps).toBeGreaterThan(8);
          if (fps === 60) expect(frames).toBeGreaterThan(20);
          expect(slid).toBeLessThan(0.12 * speed);
        });

  it('takes up both feet and stands still after stopping', () => {
    const A = new BoltAnim(flat), i = start(flat);
    for (let n = 0; n < 90; n++) (drive(i, flat, 7.8, 0), A.update(i));
    for (let n = 0; n < 60; n++) (drive(i, flat, 0, 0), A.update(i));
    expect(A.feet.every((f) => f.down)).toBe(true);
    expect(A.joints.FootL.p.x - A.joints.FootR.p.x).toBeGreaterThan(0.3);
    expect(A.joints.Head.p.y).toBeGreaterThan(1.2);
  });

  for (const fps of [60, 30])
    it(`stands on uneven ground without a tremble in either boot, ${fps} fps`, () => {
      let worst = 0;
      for (let place = 0; place < 40; place++) {
        const A = new BoltAnim(hills), i = start(hills), dir = place * 0.7;
        Object.assign(i, { x: place * 1.3, z: place * 0.9, y: hills(place * 1.3, place * 0.9), face: dir, dt: 1 / fps, t: place * 3, carry: place % 3 === 0 });
        if (place % 2) for (let n = 0; n < fps; n++) (drive(i, hills, 2 + (place % 5), dir), A.update(i));
        for (let n = 0; n < 1.5 * fps; n++) (drive(i, hills, 0, i.face), A.update(i));
        const was = [new Vector3(), new Vector3()];
        for (let n = 0; n < 10 * fps; n++) {
          drive(i, hills, 0, i.face); // his breathing and swaying go on
          A.update(i);
          for (const k of [0, 1] as const) {
            const heel = sole(A, i, k, -0.17), toe = sole(A, i, k, 0.24);
            if (n > 0) worst = Math.max(worst, Math.abs(heel.y - toe.y - was[k].x), Math.abs(heel.y - was[k].y));
            was[k].set(heel.y - toe.y, heel.y, 0);
          }
        }
      }
      expect(worst).toBeLessThan(0.001); // 1 mm from one frame to the next
    });

  for (const speed of [0.5, 0.9, 1.5, 2.5])
    it(`rolls each boot without a tremble in a slow walk over uneven ground: ${speed} m/s`, () => {
      let worst = 0;
      for (let place = 0; place < 30; place++) {
        const A = new BoltAnim(hills), i = start(hills), dir = place * 0.7, turns = [0, 0], was = [NaN, NaN], way = [0, 0];
        Object.assign(i, { x: place * 1.3, z: place * 0.9, y: hills(place * 1.3, place * 0.9), face: dir });
        for (let n = 0; n < 5 * 60; n++) {
          drive(i, hills, speed, dir);
          A.update(i);
          for (const k of [0, 1] as const) {
            const f = A.feet[k], d = f.pitch - was[k]!;
            was[k] = f.down ? f.pitch : NaN;
            if (!f.down) turns[k] = way[k] = 0;
            else if (Math.abs(d) > 0.003) {
              if (d * way[k]! < 0) worst = Math.max(worst, ++turns[k]!);
              way[k] = d;
            }
          }
        }
      }
      expect(worst).toBeLessThan(6); // heel, sole, toes: a few turns while a boot is down; a tremble has a dozen
    });
});

describe('poses', () => {
  it('stays finite, and never bends a knee backward, through every action in any order', () => {
    const A = new BoltAnim(hills), i = start(hills);
    let r = 7;
    const rnd = (): number => (r = (r * 16807) % 2147483647) / 2147483647;
    const dir = new Vector3(), knee = new Vector3();
    let speed = 0, face = 0;
    for (let n = 0; n < 6000; n++) {
      if (n % 23 === 0) {
        const a = Math.floor(rnd() * 12);
        speed = rnd() < 0.5 ? 0 : rnd() * 7.8;
        face += (rnd() - 0.5) * 5;
        i.dig = a === 1;
        i.weld = a === 2;
        i.carry = a === 2 || a === 3;
        i.reveal = a === 4;
        i.wait = a === 5 ? 1 : 0;
        i.lie = a === 6 ? rnd() : 0;
        i.stumble = a === 7 ? 1 : 0;
        i.strike = a === 8 ? 0 : null;
        i.look = a === 9 ? { yaw: 1, pitch: 0.3 } : null;
        if (a === 10) i.x += 20;
      }
      if (i.strike != null) i.strike += i.dt;
      i.stumble = Math.max(0, i.stumble - i.dt);
      i.dt = [1 / 60, 0.05, 0, 1 / 144][Math.floor(n / 500) % 4]!;
      drive(i, hills, speed, face, i.ground && n % 311 === 0);
      A.update(i);
      expect(finite(A), `frame ${n}`).toBe(true);
      for (const [th, sh, ft] of [['ThighL', 'ShinL', 'FootL'], ['ThighR', 'ShinR', 'FootR']] as const) {
        const a = A.joints[th].p, b = A.joints[sh].p, c = A.joints[ft].p;
        expect(a.distanceTo(b)).toBeCloseTo(THIGH, 3);
        expect(b.distanceTo(c)).toBeCloseTo(SHIN, 3);
        // the knee lies on the shin's front side of the line from hip to ankle
        dir.subVectors(c, a).normalize();
        knee.subVectors(b, a);
        knee.addScaledVector(dir, -knee.dot(dir));
        if (knee.length() > 0.01) expect(knee.dot(new Vector3(0, 0, 1).applyQuaternion(A.joints[sh].q))).toBeGreaterThan(-1e-3);
      }
    }
  });

  it('brings the wrench down in front of him at 0.43 s', () => {
    const A = new BoltAnim(flat), i = start(flat);
    A.update(i);
    i.strike = 0;
    const tip = new Vector3();
    let high = 0;
    while (i.strike < 0.43) {
      i.strike += i.dt;
      A.update(i);
      tip.set(0, 0, 0.575).applyQuaternion(A.joints.Wrench.q).add(A.joints.Wrench.p);
      high = Math.max(high, tip.y);
    }
    expect(high).toBeGreaterThan(1.7);
    expect(tip.z).toBeGreaterThan(0.9);
    expect(tip.y).toBeGreaterThan(0.8);
    expect(tip.y).toBeLessThan(1.5);
  });

  it('carries the part resting on his head, a hand on each side', () => {
    const A = new BoltAnim(flat), i = start(flat);
    i.carry = true;
    for (let n = 0; n < 90; n++) (drive(i, flat, 6.24, 0), A.update(i));
    const bottom = A.anchor.p.y - A.load.h;
    expect(bottom).toBeGreaterThan(A.joints.Head.p.y + 0.68);
    expect(bottom).toBeLessThan(A.joints.Head.p.y + 0.73);
    for (const [h, s] of [[A.joints.HandL, 1], [A.joints.HandR, -1]] as const) {
      expect(h.p.y).toBeGreaterThan(bottom - 0.02);
      expect(h.p.y).toBeLessThan(A.anchor.p.y + A.load.h);
      expect(s * (h.p.x - A.anchor.p.x) - A.load.w).toBeGreaterThan(-0.02);
      expect(s * (h.p.x - A.anchor.p.x) - A.load.w).toBeLessThan(0.08);
    }
  });

  it('kneels, sits and lies down without sinking into the ground', () => {
    for (const [set, low, high] of [[{ dig: true }, 0.25, 0.45], [{ wait: 1 }, 0.1, 0.25], [{ lie: 1 }, 0.4, 0.7]] as const) {
      const A = new BoltAnim(flat), i = Object.assign(start(flat), set);
      for (let n = 0; n < 90; n++) (drive(i, flat, 0, 0), A.update(i));
      expect(A.joints.Hips.p.y).toBeGreaterThan(low);
      expect(A.joints.Hips.p.y).toBeLessThan(high);
      for (const n of ['ShinL', 'ShinR', 'HandL', 'HandR'] as const) expect(A.joints[n].p.y, n).toBeGreaterThan(0.04);
    }
  });
});
