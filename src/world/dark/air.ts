// What hangs in the dark crater. The Moon has no air, so a beam cannot be seen; but fine frost dust hangs about here, and whatever
// flies through a light shows it: his lamp's cone, the way of the sun from mirror to mirror, the white grains that rise from the ice.
import * as THREE from 'three';
import { mulberry32 } from '../../core/math';
import { tier } from '../../render/quality';
import { BEAMS, LIGHT_GLSL, U } from './shade';
import { DOWN, PLAN, toWorld } from './plan';

/** Written by set.ts: how clearly each beam shows (0..1), all of it at once. steam: s since the great light, for the grains that leave the ice. */
export const air = { shown: { value: new Array<number>(BEAMS).fill(0) }, cone: { value: 1 }, steam: { value: 0 }, him: { value: new THREE.Vector3() }, at: { value: new THREE.Vector3() } };
const uH = { value: 400 }, size = new THREE.Vector2();
const height = (r: THREE.WebGLRenderer): void => {
  const t = r.getRenderTarget();
  uH.value = t ? t.height : r.getDrawingBufferSize(size).y;
};
const END = `
        #include <tonemapping_fragment>
        #include <colorspace_fragment>`;

/** Fine frost that hangs in a box round him, the same grains again and again; dark until something lights them. */
function motes(): THREE.Points {
  const N = Math.round(1500 * (0.45 + 0.55 * tier.density)), r = mulberry32(3), p = new Float32Array(N * 3), g = new THREE.BufferGeometry();
  for (let i = 0; i < p.length; i++) p[i] = r();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { ...U, uAt: air.at, uH, uShown: air.shown },
    vertexShader: `uniform vec3 uAt; uniform float uH, uShown[${BEAMS}]; varying vec3 vC; ${LIGHT_GLSL}
      void main(){
        vec3 box = vec3(26., 8., 26.), drift = vec3(sin(uT * .11 + position.y * 40.) * .5, -uT * .035 * (.4 + position.x), cos(uT * .09 + position.x * 31.) * .5);
        vec3 lo = uAt - vec3(13., 1.2, 13.), w = lo + mod(position * box + drift - lo, box);
        w.y = uAt.y - .2 + mod(position.y * box.y - uT * .03 - uAt.y, box.y);
        vec3 d = w - uLampAt; float l = length(d); d /= max(l, .01);
        float c = dot(d, uLampDir), lamp = uLamp * smoothstep(.83, .98, c) / (1. + l * l * .035) * smoothstep(.5, 1.6, l) * (1. - smoothstep(9., 15., l));
        float beam = 0.; for (int i = 0; i < ${BEAMS}; i++) if (uFrom[i].w > .001) beam += inBeam(i, w, .12) * (.35 + uShown[i]);
        float tw = .55 + .45 * sin(uT * (1.1 + 2. * position.z) + position.x * 50.);
        vC = (vec3(1., .82, .60) * lamp * .8 + uGold * beam * 2.6 + iceAt(w, vec3(0., 1., 0.)) * .28 + globeOn(w, normalize(uGlobe.xyz - w)) * .5 + uStar * .5) * tw;
        vec4 mv = viewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((.012 + .016 * position.z) * projectionMatrix[1][1] * uH * .5 / max(-mv.z, .1), 1., 9.);
        vC *= smoothstep(.4, 1.6, -mv.z);
      }`,
    fragmentShader: `varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * smoothstep(1., .1, d), 1.);${END} }`,
  });
  const o = new THREE.Points(g, m);
  o.frustumCulled = false;
  o.renderOrder = 6;
  o.onBeforeRender = height;
  return o;
}

/** The ways of the sun, drawn as soft square shafts, each whole in every picture; almost nothing until dust flies in them. */
function shafts(): THREE.InstancedMesh {
  const g = new THREE.BoxGeometry(1, 1, 1, 1, 1, 1).translate(0, 0, 0.5);
  g.deleteAttribute('uv');
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { ...U, uShown: air.shown, uAside: air.him },
    vertexShader: `uniform float uShown[${BEAMS}]; varying vec3 vP; varying float vI, vFar;
      ${LIGHT_GLSL}
      void main(){
        int i = gl_InstanceID; vec3 w = uWay[i].xyz, s = normalize(cross(w, vec3(0., 1., 0.))), u = cross(s, w);
        vP = uFrom[i].xyz + (s * position.x + u * position.y) * 2. + w * position.z * uWay[i].w; vI = float(i);
        // with the eye in it or close beside it, it would veil the whole picture: it thins out before the eye comes there
        vec3 o = cameraPosition - uFrom[i].xyz; vFar = mix(.12, 1., smoothstep(.7, 2.4, length(o - w * clamp(dot(o, w), 0., uWay[i].w))));
        gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); if (uFrom[i].w * uShown[i] < .002) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    // how much of the shaft the eye looks through: the way through a box, worked out, not marched
    fragmentShader: `uniform vec3 uAside; uniform float uShown[${BEAMS}]; varying vec3 vP; varying float vI, vFar; ${LIGHT_GLSL}
      void main(){
        int i = int(vI + .5); vec3 w = uWay[i].xyz, s = normalize(cross(w, vec3(0., 1., 0.))), u = cross(s, w), v = normalize(vP - cameraPosition), o = cameraPosition - uFrom[i].xyz;
        // seen from outside, its near sides carry it (its far ones may lie in a rock); with the eye in it or right at it these are cut away, and the far ones do
        float deep0 = dot(o, w); bool at = max(abs(dot(o, s)), abs(dot(o, u))) < 1.5 && deep0 > -.5 && deep0 < uWay[i].w + .5; if (gl_FrontFacing != at) discard;
        vec2 p = vec2(dot(o, s), dot(o, u)), k = vec2(dot(v, s), dot(v, u)); float h = .78;
        vec2 k2 = sign(k) * max(abs(k), 1e-4) + step(abs(k), vec2(0.)) * 1e-4, a = (-h - p) / k2, b = (h - p) / k2, lo = min(a, b), hi = max(a, b);
        // its two ends cut the way as its sides do: asked only of the middle, they stood in the picture as a hard edge
        float full = uWay[i].w, go = dot(v, w); go = (go < 0. ? -1. : 1.) * max(abs(go), 1e-4); float e0 = -dot(o, w) / go, e1 = (full - dot(o, w)) / go;
        float t0 = max(max(max(lo.x, lo.y), min(e0, e1)), 0.), t1 = min(min(hi.x, hi.y), max(e0, e1)); if (t1 <= t0) discard;
        float mid = (t0 + t1) * .5; vec3 c = o + v * mid; float along = dot(c, w);
        vec2 q = vec2(dot(c, s), dot(c, u)) / h; float thick = min(t1 - t0, 2.6), core = max(1. - q.x * q.x, 0.) * max(1. - q.y * q.y, 0.) * 1.25;
        float n = texture2D(uTile, vec2(along * .021 - uT * .006, dot(c, u) * .09 + vI * .3)).b, n2 = texture2D(uTile, vec2(along * .043 + uT * .004, dot(c, s) * .12 + .5)).b;
        float soft = smoothstep(0., .5, along) * smoothstep(0., .8, full - along + .4) * smoothstep(.8, 6.5, mid);
        // what hangs between the eye and him draws aside: he is never lost in it
        vec3 him = uAside - cameraPosition; float deep = dot(him, v); soft *= 1. - .8 * smoothstep(1.9, .5, length(him - v * deep)) * smoothstep(deep + .5, deep - .7, mid);
        vec3 col = uGold * thick * core * (.42 + 1.7 * n * n2) * soft * uShown[i] * uFrom[i].w * .30 * clamp(vFar, 0., 1.);
        gl_FragColor = vec4(col, 1.);${END}
      }`,
  });
  const o = new THREE.InstancedMesh(g, m, BEAMS);
  o.frustumCulled = false;
  o.renderOrder = 7;
  return o;
}

/** The cone of his lamp, a breath of dust in it. Placed by set.ts. */
function cone(): THREE.Mesh {
  const g = new THREE.ConeGeometry(3.0, 9, 28, 1, true).translate(0, -4.5, 0).rotateX(-Math.PI / 2);
  const o = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { ...U, uCone: air.cone },
    vertexShader: 'varying vec3 vP, vN; varying float vL; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vL = position.z; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vP, vN; varying float vL; uniform float uLamp, uCone, uT; uniform sampler2D uTile;
      void main(){
        vec3 e = normalize(cameraPosition - vP); float f = abs(dot(normalize(vN), e)), n = texture2D(uTile, vec2(vP.x + vP.z, vP.y * 1.4) * .11 + uT * .004).b;
        float k = pow(f, 2.4) * exp(-vL * .30) * smoothstep(0., .5, vL) * smoothstep(9., 5., vL) * (.45 + .9 * n) * smoothstep(.8, 3., length(cameraPosition - vP));
        gl_FragColor = vec4(vec3(1., .80, .56) * k * uLamp * uCone * .11, 1.);${END}
      }`,
  }));
  o.renderOrder = 6;
  o.frustumCulled = false;
  return o;
}

/** Frost lets go of the blades and rises straight up, gold in the light and blue between; high up it only drifts. */
function steam(): THREE.Points {
  const N = Math.round(1700 * (0.5 + 0.5 * tier.density)), r = mulberry32(6), p = new Float32Array(N * 3), g = new THREE.BufferGeometry(), F = toWorld({ ...PLAN.flower, h: DOWN });
  for (let i = 0; i < p.length; i++) p[i] = r();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, uSteam: air.steam, uH },
    vertexShader: `uniform float uSteam, uH; varying vec3 vC; ${LIGHT_GLSL}
      void main(){
        float life = 15. + 9. * position.y, age = uSteam - position.x * life, t = mod(age, life) / life, a = mix((floor(position.z * 7.) + .2 + .6 * fract(position.z * 7.)) * .8976 + .56, 3.1416 + (fract(position.z * 91.) - .5) * .5, step(.72, fract(position.z * 5.7))) + t * .5, high = step(.72, fract(position.z * 5.7)), up = t * mix(9. + 8. * position.y, 34., high) + fract(position.y * 3.3) * mix(4.2, 20., high), wide = 5. + 1.1 * (fract(position.x * 7.31) - .5) + t * t * 2.2;
        vec3 w = vec3(${F.x.toFixed(2)}, ${F.y.toFixed(2)}, ${F.z.toFixed(2)}) + vec3(sin(a) * wide, up + .4, -cos(a) * wide) + vec3(sin(uT * .5 + position.y * 30.), 0., cos(uT * .43 + position.x * 40.)) * .22;
        float beam = 0.; for (int i = 0; i < ${BEAMS}; i++) if (uFrom[i].w > .001) beam += inBeam(i, w, .2);
        float k = step(0., age) * smoothstep(0., .07, t) * pow(1. - t, 1.3) * (.6 + .4 * sin(uT * 2.2 + position.y * 60.));
        vC = (vec3(.20, .34, .58) + globeOn(w, normalize(uGlobe.xyz - w)) * 2.6 + uGold * beam * 3.) * k;
        vec4 mv = viewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * mv; if (k <= 0.) gl_Position = vec4(2., 2., 2., 1.);
        gl_PointSize = clamp((.034 + .075 * fract(position.y * 9.7)) * projectionMatrix[1][1] * uH * .5 / max(-mv.z, .1), 1.3, 16.);
      }`,
    fragmentShader: `varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * (smoothstep(1., 0., d) * .7 + smoothstep(.35, 0., d)), 1.);${END} }`,
  });
  const o = new THREE.Points(g, m);
  o.frustumCulled = false;
  o.renderOrder = 8;
  o.visible = false;
  o.onBeforeRender = height;
  return o;
}
export function darkAir(): { motes: THREE.Points; shafts: THREE.InstancedMesh; cone: THREE.Mesh; steam: THREE.Points } {
  return { motes: motes(), shafts: shafts(), cone: cone(), steam: steam() };
}
