// Puts the assets in place, lights them, and lays the cables and the extra foreground rocks.
import * as THREE from 'three';
import { limitCasters, limitRocks } from './casters';
import { BOLT, CHIN, CLEAR, EARTH_DIR, KEY_DIR, FOREGROUND_ROCKS, LEG_SWING, MARKER_SHIFT, PROPS, ROCKET_YAW, SUN_DIR, VIEW, WELD_STEP, heading } from './layout';
import type { Assets } from './assets';
import type { Tier } from './quality';
import { heightLookup, need, rng } from './util';

export interface Stage {
  bolt: THREE.Object3D;
  weldPoint: THREE.Vector3;
  weldNormal: THREE.Vector3; // away from the nozzle surface
  engineMarker: THREE.Object3D;
  sun: THREE.DirectionalLight;
  groundY(x: number, z: number): number;
}

export function buildStage(scene: THREE.Scene, a: Assets, renderer: THREE.WebGLRenderer, tier: Tier): Stage {
  scene.add(a.ground);
  a.ground.updateMatrixWorld(true);
  const groundY = heightLookup(need(a.ground, 'Ground_Mesh') as THREE.Mesh);
  const ray = new THREE.Raycaster();

  a.rocket.rotation.y = ROCKET_YAW;
  const up = new THREE.Vector3(0, 1, 0);
  for (const [name, swing] of Object.entries(LEG_SWING)) {
    const leg = need(a.rocket, name);
    leg.position.applyAxisAngle(up, swing);
    leg.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(up, swing));
  }
  scene.add(a.rocket);
  for (const [name, s] of Object.entries(PROPS)) {
    const o = need(a.props, name);
    o.position.set(s.x, groundY(s.x, s.z) - (s.sink ?? 0.01), s.z);
    o.rotation.y = s.yaw;
    o.scale.setScalar(s.scale ?? 1);
    scene.add(o);
  }
  scene.updateMatrixWorld(true);

  // Weld_Target sits on the bell's outline in this view; step a little round the bell so the sparks play in front of it.
  // The seam must also stay below Bolt's visor, so take the highest point of the bell that is not above his chin.
  const weldPoint = need(a.rocket, 'Weld_Target').getWorldPosition(new THREE.Vector3());
  const out = new THREE.Vector3(weldPoint.x, 0, weldPoint.z).normalize().applyAxisAngle(up, WELD_STEP);
  const mech = need(a.rocket, 'Rocket_Mech'), from = out.clone().multiplyScalar(3.2), inward = out.clone().negate();
  for (let y = Math.min(weldPoint.y, CHIN); y < CHIN + 0.4; y += 0.02) {
    ray.set(from.setY(y), inward);
    const seam = ray.intersectObject(mech, true)[0];
    if (seam && Math.hypot(seam.point.x, seam.point.z) > 0.8) { // nearer the axis: the ray went in under the rim
      weldPoint.copy(seam.point);
      break;
    }
  }
  const weldNormal = out.clone().setY(0.35).normalize();

  // Bolt stands on the left of the nozzle, turned toward the weld with his face a little toward the camera.
  const bolt = need(a.bolt, 'Bolt');
  const stand = weldPoint.clone().add(new THREE.Vector3(BOLT.dx, 0, BOLT.dz));
  bolt.position.set(stand.x, groundY(stand.x, stand.z), stand.z);
  bolt.rotation.y = BOLT.yaw;
  bolt.scale.setScalar(BOLT.scale);
  scene.add(bolt);

  const sun = lights(scene, tier);
  scene.environment = environment(renderer);
  scene.environmentIntensity = 0.65;
  const engineMarker = need(a.rocket, 'Engine_Marker');
  engineMarker.position.add(MARKER_SHIFT);
  scene.updateMatrixWorld(true);
  cables(scene, bolt, groundY);
  scene.add(contactShade(scene, groundY));
  const clear: [x: number, z: number, r: number][] = [[bolt.position.x, bolt.position.z, CLEAR.bolt]];
  for (const n of [0, 1, 2]) {
    const pad = foot(need(a.rocket, `Rocket_Leg_${n}`));
    clear.push([pad.x, pad.z, CLEAR.pad]);
  }
  moreRocks(a.ground, groundY, clear);
  limitCasters(scene);
  return { bolt, weldPoint, weldNormal, engineMarker, sun, groundY };
}

function lights(scene: THREE.Scene, tier: Tier): THREE.DirectionalLight {
  const sun = new THREE.DirectionalLight('#ffc48a', 10.5);
  const focus = new THREE.Vector3(-1.5, 2.5, 1.5);
  sun.target.position.copy(focus);
  sun.position.copy(focus).addScaledVector(KEY_DIR, 70);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(tier.shadow);
  // The box is wide across the light so that it also reaches the dish; depth costs nothing.
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 8, bottom: -7, near: 1, far: 110 });
  sun.shadow.normalBias = 0.03;
  sun.shadow.bias = -0.0004;
  sun.shadow.radius = 2.2;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight('#7f9cf0', '#20263c', 0.48));
  // Sunlight thrown back from the camera's side: without it the hull facing us goes black. Almost level, so that it reaches
  // upright metal but hardly touches the ground, whose shadows must stay dark.
  const bounce = new THREE.DirectionalLight('#ffe2c8', 1.5);
  bounce.position.copy(heading(35, 3.5));
  scene.add(bounce);
  const earthshine = new THREE.DirectionalLight('#7fb0ff', 0.35);
  earthshine.position.copy(EARTH_DIR).add(new THREE.Vector3(0.9, 0.5, 0.9));
  scene.add(earthshine);
  return sun;
}

/** What the metal parts reflect: dark sky, warm sun side, blue Earth, sunlit regolith below. Rendered at start and after a lost WebGL context. */
export function environment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uSun: { value: SUN_DIR }, uEarth: { value: EARTH_DIR } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vD; uniform vec3 uSun, uEarth;
      void main(){
        vec3 d = normalize(vD);
        vec2 sh = normalize(uSun.xz); float side = dot(normalize(d.xz + 1e-5), sh);
        vec3 sky = mix(vec3(.05, .07, .13), vec3(.10, .13, .22), exp(-max(d.y, 0.) * 4.));
        sky += vec3(1., .5, .18) * 9. * pow(max(dot(d, normalize(uSun + vec3(0., .12, 0.))), 0.), 26.);
        sky += vec3(.25, .5, 1.) * 1.6 * pow(max(dot(d, uEarth), 0.), 60.);
        // Soft cool card on the camera side: keeps shadowed metal readable, like a bounce board on a film set.
        sky += vec3(.42, .52, .85) * .55 * pow(max(dot(d, normalize(vec3(.75, .35, .55))), 0.), 5.);
        vec3 land = mix(vec3(.20, .15, .15), vec3(.62, .36, .20), .5 - .5 * side) * (.55 + .5 * smoothstep(0., -.7, d.y));
        gl_FragColor = vec4(mix(land, sky, smoothstep(-.03, .03, d.y)), 1.);
      }`,
  })));
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(s, 0.015, 0.1, 50).texture;
  pm.dispose();
  return tex;
}

function cables(scene: THREE.Scene, bolt: THREE.Object3D, groundY: (x: number, z: number) => number): void {
  const at = (name: string, x = 0, y = 0, z = 0): THREE.Vector3 => need(scene, name).localToWorld(new THREE.Vector3(x, y, z));
  /** From p along the ground in an S to q; `drop` are points of the free end before it reaches q. */
  const lay = (p: THREE.Vector3, q: THREE.Vector3, bow: number, r: number, drop: THREE.Vector3[] = []): THREE.TubeGeometry => {
    const land = drop[0] ?? q, side = new THREE.Vector3().subVectors(land, p).cross(new THREE.Vector3(0, 1, 0)).setY(0).normalize();
    const pts = [p];
    for (const t of [0.12, 0.25, 0.4, 0.55, 0.7, 0.85]) {
      const m = p.clone().lerp(land, t).addScaledVector(side, bow * Math.sin(t * Math.PI * 2) * (1 + 0.5 * t));
      m.y = groundY(m.x, m.z) + r * 0.8; // slightly pressed into the dust
      pts.push(m);
    }
    pts.push(...drop, q);
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 110, r, 8);
  };
  const mat = new THREE.MeshStandardMaterial({ color: '#1b1814', roughness: 0.6, metalness: 0.1 });
  // Ribbed hose without geometry: a ring profile along the tube (metres in uv.x) shades and tilts the surface.
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAlong; varying vec3 vAxis; attribute vec3 axis;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlong = uv.x; vAxis = normalMatrix * axis;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlong; varying vec3 vAxis;')
      .replace('#include <map_fragment>', 'float ring = vAlong * 6.2832 / .055; diffuseColor.rgb *= .25 + 1.5 * smoothstep(-.7, .9, sin(ring));')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal - normalize(vAxis) * cos(ring) * .8);');
  };
  const heel = at('Bolt', -0.32, 0, -0.98);
  heel.y = groundY(heel.x, heel.z) + 0.035;
  const geos = [
    lay(at('Battery_CableR'), at('Bolt', -0.1, 0.6, -0.48), 0.17, 0.045, [heel, at('Bolt', -0.24, 0.16, -0.8), at('Bolt', -0.15, 0.42, -0.66)]),
    lay(at('Battery_CableL'), at('Toolbox', 0.5, 0.05, -0.55), 0.16, 0.04),
  ];
  for (const g of geos) {
    ribs(g);
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }
}

/** For the hose shader: uv.x becomes metres along the tube, `axis` its direction. */
function ribs(g: THREE.TubeGeometry): void {
  const { path, tubularSegments: n, radialSegments: k } = g.parameters, uv = g.getAttribute('uv'), length = path.getLength();
  const axis = new Float32Array(uv.count * 3);
  for (let i = 0; i <= n; i++) {
    const d = path.getTangentAt(i / n);
    for (let j = 0; j <= k; j++) { const v = i * (k + 1) + j; uv.setX(v, (i / n) * length); d.toArray(axis, v * 3); }
  }
  g.setAttribute('axis', new THREE.BufferAttribute(axis, 3));
}

/** Soft dark patches where the props touch the ground: [root, half width, half depth, soft margin, strength], sizes in the prop's own metres. One draw call. */
function contactShade(scene: THREE.Scene, groundY: (x: number, z: number) => number): THREE.Mesh {
  const spots: [name: string, w: number, d: number, soft: number, strength: number][] = [
    ['Toolbox', 0.66, 0.36, 0.3, 0.85], ['BatteryCase', 0.36, 0.2, 0.2, 0.8], ['ToolMat', 1.0, 0.62, 0.22, 0.6],
  ];
  const N = 14, pos: number[] = [], look: number[] = [], index: number[] = [], v = new THREE.Vector3();
  for (const [name, w, d, soft, strength] of spots) {
    const o = need(scene, name), first = pos.length / 3;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      v.set((i / N - 0.5) * 2 * (w + soft), 0, (j / N - 0.5) * 2 * (d + soft));
      const far = Math.hypot(Math.max(0, Math.abs(v.x) - w), Math.max(0, Math.abs(v.z) - d)) / soft;
      o.localToWorld(v);
      pos.push(v.x, groundY(v.x, v.z) + 0.012, v.z);
      look.push(strength * (1 - Math.min(1, far)) ** 2);
      if (i < N && j < N) { const a = first + j * (N + 1) + i, b = a + N + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aA', new THREE.Float32BufferAttribute(look, 1));
  g.setIndex(index);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'attribute float aA; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(.010, .009, .012, vA); }',
  }));
  m.renderOrder = 1;
  return m;
}

/** Where a leg stands: the centre of its lowest 0.3 m. */
function foot(leg: THREE.Object3D): THREE.Vector3 {
  const box = new THREE.Box3(), v = new THREE.Vector3(), low = new THREE.Box3().setFromObject(leg).min.y + 0.3;
  leg.traverse((o) => {
    const pos = (o as THREE.Mesh).geometry?.getAttribute('position');
    for (let i = 0; pos && i < pos.count; i += 3) if (v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).y < low) box.expandByPoint(v);
  });
  return box.getCenter(new THREE.Vector3());
}

/** Rocks added to the instanced sets for the composition: big soft ones in the corner. Rocks of the ground asset that would stand in a footpad or in Bolt are dropped. */
function moreRocks(ground: THREE.Object3D, groundY: (x: number, z: number) => number, clear: [x: number, z: number, r: number][]): void {
  const r = rng(19);
  const free = (x: number, z: number, size: number): boolean => clear.every(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) > cr + size);
  const put: [variant: number, x: number, z: number, size: number, lift: number][] = [];
  const axis = Math.atan2(VIEW.target.x - VIEW.pos.x, VIEW.target.z - VIEW.pos.z);
  for (const [variant, left, d, size, lift] of FOREGROUND_ROCKS) {
    const h = axis + THREE.MathUtils.degToRad(left);
    put.push([variant, VIEW.pos.x + Math.sin(h) * d, VIEW.pos.z + Math.cos(h) * d, size, lift]);
  }
  const casters: THREE.InstancedMesh[] = [];
  for (let v = 0; v < 5; v++) {
    const list = put.filter((p) => p[0] === v);
    const node = need(ground, `Rock_${v}`);
    let src: THREE.InstancedMesh | undefined;
    node.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh) src ??= o as THREE.InstancedMesh; });
    if (!src) continue;
    if (!list.length) { if (src.castShadow) casters.push(src); continue; }
    const out = new THREE.InstancedMesh(src.geometry, src.material, src.count + list.length);
    const m0 = new THREE.Matrix4(), w0 = new THREE.Matrix4(), t = new THREE.Matrix4();
    let kept = 0;
    // Re-use instance 0 as a template: its world matrix already holds the vertex de-quantisation.
    src.getMatrixAt(0, m0);
    w0.multiplyMatrices(src.matrixWorld, m0);
    src.geometry.computeBoundingSphere();
    const ball = src.geometry.boundingSphere!.clone().applyMatrix4(w0);
    const inv = src.matrixWorld.clone().invert();
    const at = new THREE.Vector3(), local = src.geometry.boundingSphere!;
    for (let i = 0; i < src.count; i++) {
      src.getMatrixAt(i, t);
      at.copy(local.center).applyMatrix4(t).applyMatrix4(src.matrixWorld);
      if (free(at.x, at.z, 0.6 * local.radius * t.getMaxScaleOnAxis() * src.matrixWorld.getMaxScaleOnAxis())) out.setMatrixAt(kept++, t);
    }
    list.forEach(([, x, z, size, lift]) => {
      const s = size / ball.radius;
      const w = new THREE.Matrix4().makeTranslation(x, groundY(x, z) + size * lift, z)
        .multiply(new THREE.Matrix4().makeRotationY(r() * 6.28))
        .multiply(new THREE.Matrix4().makeScale(s, s, s))
        .multiply(new THREE.Matrix4().makeTranslation(-ball.center.x, -ball.center.y, -ball.center.z))
        .multiply(w0);
      out.setMatrixAt(kept++, w.premultiply(inv));
    });
    out.count = kept;
    out.position.copy(src.position); out.quaternion.copy(src.quaternion); out.scale.copy(src.scale);
    out.castShadow = src.castShadow; out.receiveShadow = true;
    out.name = src.name;
    src.parent!.add(out);
    src.removeFromParent();
    if (out.castShadow) casters.push(out);
  }
  limitRocks(casters, new THREE.Vector3(-1.5, 0, 1.5), 13);
}
