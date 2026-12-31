// __lw.gfx(): the cost of one whole frame, shadow pass included. Draws two frames to measure it.
// __lw.cam({ yaw, pitch, dist, fp, fpPitch, face, free, fov }): place the game's camera at once (radians; fov: its lens in degrees, null: the usual one); free: { pos, look }; gives how it stands
// looks from anywhere, null gives the camera back. __lw.freeze(on): hold the game still while a picture is taken.
// __lw.meshes(): [name, triangles, casts] of everything visible, before frustum culling, largest first.
// __lw.drawn(): what one frame really draws, shadow pass included: { name: [triangles, calls, of them in the shadow map] }.
// __lw.boltPose(): 0..1, how far he is into digging.
// __lw.fx(kind, x, y, z): fire an effect by hand: 'sparks' (with flash and glow), 'dust', 'hole', 'prints'; 'fire' starts
// or stops the engine of the test fire.
import type * as THREE from 'three';
import { CAMERA } from '../config/tuning';
import { V } from '../core/three-helpers';
import { B, bolt, turnBolt } from '../actors/bolt';
import { zoomCam } from '../camera/rig';
import { cam, type CamState } from '../camera/state';
import { OP, setPaused } from '../game/state';
import { ignite } from '../world/rocket';
import { heightAt } from '../world/terrain';
import { addHole, addPrint } from '../fx/ground-marks';
import { dust, emit, sparks } from '../fx/particles';
import { liveQuality } from '../render/post';
import { drawNow, stage } from '../render/stage';
import { tier } from '../render/quality';
import { FLASH, camera, flash, getRenderer, scene } from '../render/renderer';
import { addHooks } from './hooks';

const r = (a: number): number => (Math.random() - 0.5) * a;
type XYZ = [number, number, number];
addHooks({
  cam: ({ free, face, fov, ...pose }: Partial<CamState> & { face?: number; fov?: number | null; free?: { pos: XYZ; look: XYZ } | null } = {}): CamState => {
    Object.assign(cam, pose);
    if (fov !== undefined) zoomCam(fov, 0);
    if (face != null) turnBolt((B.face = face)); // and a turn he was about to make by himself is off
    if (free !== undefined) OP.cineCam = free && { pos: V(...free.pos), look: V(...free.look) };
    if (OP.cineCam) camera.position.copy(OP.cineCam.pos);
    else if (cam.fp) camera.position.set(B.pos.x, heightAt(B.pos.x, B.pos.z) + CAMERA.eyeHeight, B.pos.z);
    else OP.snap = true;
    return { ...cam };
  },
  boltPose: () => ({ dig: bolt.anim.dig }),
  freeze: (on: boolean) => setPaused('debug', on),
  fx: (kind: 'sparks' | 'dust' | 'hole' | 'prints' | 'fire', x: number, y: number, z: number) => {
    if (kind === 'fire') {
      ignite.on = !ignite.on;
      ignite.t = 0;
      ignite.off = ignite.on ? 0 : 1.1;
      return;
    }
    if (kind === 'sparks') {
      for (let i = 0; i < 60; i++) emit(sparks, x, y, z, r(2.6), 0.6 + Math.random() * 2.6, r(2.6), 1 + Math.random() * 1.5, 1.6, 0.9, 0.3);
      flash.position.set(x, y, z);
      flash.intensity = FLASH.strike;
    } else if (kind === 'dust') for (let i = 0; i < 40; i++) emit(dust, x, y, z, r(2.4), 0.6 + Math.random() * 1.6, r(2.4), 2 + Math.random(), 0.78, 0.74, 0.68);
    else if (kind === 'hole') addHole(x, z);
    else for (let i = 0; i < 24; i++) addPrint(x + (i % 2 ? 0.2 : -0.2), z + i * 0.45, 0);
  },
  meshes: () => {
    const out: [string, number, boolean][] = [];
    (stage.now?.scene ?? scene).traverseVisible((o) => {
      const m = o as THREE.Mesh & { count?: number; isInstancedMesh?: boolean }, g = m.geometry;
      if (!m.isMesh || !g) return;
      const n = Math.min(g.index ? g.index.count : g.getAttribute('position').count, g.drawRange.count) / 3;
      out.push([m.name || m.type, Math.round(n * (m.isInstancedMesh ? m.count! : 1)), m.castShadow]);
    });
    return out.sort((a, b) => b[1] - a[1]);
  },
  drawn: () => {
    const R = getRenderer(), out: Record<string, [number, number, number]> = {}, draw = R.renderBufferDirect;
    R.renderBufferDirect = (camera, sc, geometry, material, object, group) => {
      const was = R.info.render.triangles;
      draw.call(R, camera, sc, geometry, material, object, group);
      let o: THREE.Object3D | null = object;
      while (o && !o.name) o = o.parent;
      const n = R.info.render.triangles - was, e = (out[o?.name || object.type] ??= [0, 0, 0]);
      e[0] += n;
      e[1]++;
      if (!sc) e[2] += n;
    };
    drawNow(true);
    R.renderBufferDirect = draw;
    return out;
  },
  gfx: () => {
    const { info } = getRenderer();
    drawNow(false);
    const tris = info.render.triangles, calls = info.render.calls;
    drawNow(true);
    const q = liveQuality();
    return {
      tris: info.render.triangles, calls: info.render.calls, textures: info.memory.textures, geometries: info.memory.geometries, programs: info.programs?.length,
      tier: tier.test ? 'test' : tier.name, ratio: q.ratio,
      shadowTris: info.render.triangles - tris, shadowCalls: info.render.calls - calls, samples: q.samples, bloomScale: q.bloomScale,
    };
  },
});
