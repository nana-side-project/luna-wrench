// Sky: a gradient dome with the HDR sun disc, a star field, and the Earth with its atmosphere.
import * as THREE from 'three';
import { EARTH_DIR, SUN_DIR } from './layout';
import { rng } from './util';

const FAR = 900;
const EARTH_LON = { start: 20, span: 220 }; // crop of the map in assets/earth.jpg, see art/earth.py

const EARTH_RADIUS = THREE.MathUtils.degToRad(4.2);

export interface Sky { group: THREE.Group; follow(cam: THREE.Vector3): void; setPixelRatio(r: number): void }

export function buildSky(earthMap: THREE.Texture): Sky {
  const group = new THREE.Group();

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(FAR + 50, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uSun: { value: SUN_DIR } },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 vD; uniform vec3 uSun;
        void main(){
          vec3 d = normalize(vD);
          float h = max(d.y, 0.);
          float a = acos(clamp(dot(d, uSun), -1., 1.));
          vec3 c = mix(vec3(.002, .010, .024), vec3(.007, .024, .055), exp(-h * 7.));
          // Not physical (the Moon has no air): the concept image's low golden glow, flat along the horizon.
          float side = acos(clamp(dot(normalize(d.xz), normalize(uSun.xz)), -1., 1.)), up = abs(d.y - uSun.y);
          float e = length(vec2(side, up * 3.));
          c += vec3(1., .40, .09) * (.34 * exp(-e * 13.) + .05 * exp(-side * 2.2) * exp(-up * 22.)) + vec3(1., .62, .42) * .03 * exp(-length(vec2(side, up * 2.)) * 8.);
          c += vec3(1., .40, .08) * .9 * exp(-side * 2.6) * exp(-max(d.y - uSun.y, 0.) * 170.); // the orange line along the rim
          c += vec3(1., .52, .16) * 1.5 * exp(-e * 24.);
          c += (vec3(1., .50, .12) * 7. * smoothstep(.0085, .0035, a) + vec3(1., .46, .10) * 2.2 * exp(-a * 85.));
          gl_FragColor = vec4(c, 1.);
        }`,
    }),
  );
  dome.renderOrder = -10;

  const r = rng(4), N = 1500;
  const pos = new Float32Array(N * 3), look = new Float32Array(N * 4);
  const tint = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const y = r() * 1.05 - 0.05, p = r() * Math.PI * 2, q = Math.sqrt(1 - y * y);
    pos.set([Math.cos(p) * q * FAR, y * FAR, Math.sin(p) * q * FAR], i * 3);
    const mag = Math.pow(r(), 9);
    tint.setHSL(r() < 0.3 ? 0.08 : 0.6, 0.5 * r(), 0.8);
    look.set([tint.r, tint.g, tint.b].map((v) => v * (0.22 + 1.1 * mag)).concat(0.9 + 0.7 * mag), i * 4);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  starGeo.setAttribute('look', new THREE.BufferAttribute(look, 4));
  const starMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uPR: { value: 1 }, uEarth: { value: new THREE.Vector4(EARTH_DIR.x, EARTH_DIR.y, EARTH_DIR.z, Math.cos(EARTH_RADIUS)) } },
    vertexShader: `attribute vec4 look; varying vec3 vC; uniform float uPR; uniform vec4 uEarth;
      void main(){ vC = look.rgb * step(dot(normalize(position), uEarth.xyz), uEarth.w); // none behind the Earth's disc
        gl_PointSize = max(1.5, look.a * 1.5 * uPR); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * smoothstep(1., .2, d), 1.); }',
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.renderOrder = -9;

  const earth = buildEarth(earthMap);
  group.add(dome, stars, earth);
  group.traverse((o) => (o.frustumCulled = false));
  return { group, follow: (c) => group.position.copy(c), setPixelRatio: (v) => (starMat.uniforms.uPR!.value = v) };
}

/**
 * A ray-traced sphere on one quad: perfect silhouette, atmosphere drawn outside the limb, one draw call.
 * R (sphere radius) is in quad units where the quad spans -1..1.
 */
function buildEarth(map: THREE.Texture): THREE.Mesh {
  const size = FAR * Math.tan(EARTH_RADIUS); // radius of the disc
  const R = 0.8;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, premultipliedAlpha: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: {
      uMap: { value: map },
      uL: { value: new THREE.Vector3(-0.74, 0.30, 0.60).normalize() },
      uView: { value: new THREE.Vector2(127, 9).multiplyScalar(Math.PI / 180) }, // longitude / latitude at the centre
    },
    vertexShader: 'varying vec2 vP; void main(){ vP = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vP; uniform sampler2D uMap; uniform vec3 uL; uniform vec2 uView;
      const float R = ${R.toFixed(3)};
      void main(){
        vec2 p = vP / R; float r = length(p);
        float cover = 1. - smoothstep(1. - 1.5 * fwidth(r), 1., r);
        vec3 n = vec3(p, sqrt(max(1. - r * r, 0.)));
        // Body frame: roll the axis a little, then latitude, then longitude.
        float cr = cos(.20), sr = sin(.20);
        vec3 b = vec3(cr * n.x + sr * n.y, -sr * n.x + cr * n.y, n.z);
        float cl = cos(uView.y), sl = sin(uView.y);
        b = vec3(b.x, cl * b.y + sl * b.z, -sl * b.y + cl * b.z);
        float lat = asin(clamp(b.y, -1., 1.)), lon = degrees(uView.x + atan(b.x, b.z));
        vec2 uv = vec2((lon - ${EARTH_LON.start.toFixed(1)}) / ${EARTH_LON.span.toFixed(1)}, lat / 3.14159265 + .5);
        vec3 day = texture2D(uMap, uv).rgb;
        float nl = dot(n, uL), lit = smoothstep(-.30, .75, nl) * (.42 + .58 * max(nl, 0.));
        float sea = smoothstep(.0, .12, day.b - max(day.r, day.g));
        vec3 h = normalize(uL + vec3(0., 0., 1.));
        vec3 c = day * lit * 1.18 + vec3(.006, .014, .035) + sea * lit * vec3(1., .85, .65) * .10 * pow(max(dot(n, h), 0.), 30.);
        c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, .68);
        c = mix(c, vec3(.34, .50, .74) * lit, .08 + .22 * pow(1. - n.z, 1.5)); // thin haze, thicker towards the limb
        float rim = pow(1. - n.z, 2.6);
        c += vec3(.12, .42, 1.) * rim * (.04 + 1.7 * smoothstep(-.25, .5, nl));
        vec3 o = vec3(.10, .38, 1.) * exp(-max(r - 1., 0.) * 34.) * .8 * smoothstep(-.02, .7, dot(normalize(vec3(p, .15)), uL)); // ends before the disc does, or it leaves a loose arc
        o *= (1. - smoothstep(1.04, 1. / R, r));
        // Past the terminator the disc dissolves into the sky; the star shader already leaves this area empty.
        float a = cover * smoothstep(-.55, .10, nl);
        gl_FragColor = vec4(c * a + o * (1. - cover), a);
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry((size * 2) / R, (size * 2) / R), mat);
  m.position.copy(EARTH_DIR).multiplyScalar(FAR * 0.98);
  m.lookAt(0, 0, 0);
  m.renderOrder = -8;
  return m;
}
