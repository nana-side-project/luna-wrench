// Every picture the game draws goes through here: renderFrame() for the screen, renderPhoto() for Mira's memories. The
// scene is drawn into a multisampled float buffer, bloom is taken from it, and one grading pass adds the sun's glare,
// tone mapping, vignette and grain. Devices without float buffers draw straight to the screen.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GRADE } from '../config/tuning';
import { RM } from '../core/env';
import { lerp, smooth } from '../core/math';
import { SUN_DIR } from '../world/layout';
import { light, resetEnvironment, updateEnvironment } from './lighting';
import { governor, tier, tierFixed, type Live } from './quality';
import { getRenderer, markShadowsDirty, shadowState } from './renderer';

const ACROSS = new THREE.Vector2(1, 0), DOWN = new THREE.Vector2(0, 1);

/**
 * The addon ends by drawing the bloom back into the multisampled scene buffer, which costs phones a second load and
 * resolve of that buffer. This version stops at its own composite; the grading pass adds `result`.
 */
class Bloom extends UnrealBloomPass {
  private quad = new FullScreenQuad();
  constructor() {
    super(new THREE.Vector2(4, 4), GRADE.bloom, GRADE.bloomRadius, GRADE.bloomThreshold);
    // by the brightest channel instead of luminance, or cyan and red lights would never glow
    const m = this.materialHighPassFilter;
    m.fragmentShader = `uniform sampler2D tDiffuse; uniform float luminosityThreshold; varying vec2 vUv;
      void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; if (any(isnan(c)) || any(isinf(c))) c = vec3(0.); c = min(c, 24.); float v = max(c.r, max(c.g, c.b));
        gl_FragColor = vec4(c * smoothstep(luminosityThreshold, luminosityThreshold * 1.7, v), 1.); }`;
  }
  get result(): THREE.Texture {
    return this.renderTargetsHorizontal[0]!.texture;
  }
  draw(renderer: THREE.WebGLRenderer, from: THREE.Texture): void {
    const pass = (material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget): void => {
      this.quad.material = material;
      renderer.setRenderTarget(to);
      this.quad.render(renderer);
    };
    this.materialHighPassFilter.uniforms.tDiffuse!.value = from;
    pass(this.materialHighPassFilter, this.renderTargetBright);
    let src = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) {
      const blur = this.separableBlurMaterials[i]!, h = this.renderTargetsHorizontal[i]!, v = this.renderTargetsVertical[i]!;
      blur.uniforms.colorTexture!.value = src.texture;
      blur.uniforms.direction!.value = ACROSS;
      pass(blur, h);
      blur.uniforms.colorTexture!.value = h.texture;
      blur.uniforms.direction!.value = DOWN;
      pass(blur, v);
      src = v;
    }
    const mix = this.compositeMaterial.uniforms;
    mix.bloomStrength!.value = this.strength;
    mix.bloomRadius!.value = this.radius;
    pass(this.compositeMaterial, this.renderTargetsHorizontal[0]!);
  }
}

const grade = new THREE.ShaderMaterial({
  uniforms: {
    tScene: { value: null }, tBloom: { value: null }, uSun: { value: new THREE.Vector4() }, uSunR: { value: 0.01 }, uAspect: { value: 1.8 },
    uT: { value: 0 }, uExposure: { value: 1 }, uVignette: { value: GRADE.vignette }, uGrain: { value: GRADE.grain }, uWarm: { value: 1 }, uHue: { value: GRADE.hue }, uShoulder: { value: GRADE.shoulder }, uContrast: { value: 0 }, uAmber: { value: 0 },
  },
  depthTest: false, depthWrite: false, toneMapped: false,
  // How much of the sun's disc can be seen is measured in the picture itself: the sky dome is the only thing that
  // writes alpha 0, so ground and rocks in front of the sun switch its glare off.
  vertexShader: `
    varying vec2 vUv; varying float vSun; uniform sampler2D tScene; uniform vec4 uSun; uniform float uSunR, uAspect;
    void main(){
      vUv = uv;
      vSun = 0.;
      if (uSun.z > 0.) {
        for (int i = 0; i < 13; i++) {
          float a = float(i) * 2.4, r = sqrt(float(i) / 12.) * uSunR;
          vec2 p = clamp(uSun.xy + vec2(cos(a) / uAspect, sin(a)) * r, .002, .998);
          vSun += 1. - clamp(textureLod(tScene, p, 0.).a, 0., 1.);
        }
        vSun *= uSun.z / 13.;
      }
      gl_Position = vec4(position.xy, 0., 1.);
    }`,
  fragmentShader: `
    varying vec2 vUv; varying float vSun; uniform sampler2D tScene, tBloom; uniform vec4 uSun;
    uniform float uAspect, uT, uExposure, uVignette, uGrain, uWarm, uHue, uShoulder, uContrast, uAmber;
    float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    // three.js's ACESFilmicToneMapping, written out so that photos (drawn into a texture) get it too
    vec3 aces(vec3 c){
      const mat3 A = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777);
      const mat3 B = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602);
      c = A * (c / .6);
      return clamp(B * ((c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081)), 0., 1.);
    }
    void main(){
      vec3 c = texture2D(tScene, vUv).rgb;
      // With multisampling a varying reaches a little past its edge values. A pow() of what is then below 0 is no number, and phones make
      // the brightest white of it, which bloom spreads over the whole picture. Shaders must clamp; what slips through stays dark here.
      if (any(isnan(c)) || any(isinf(c))) c = vec3(0.);
      c = min(c, 60.) + texture2D(tBloom, vUv).rgb;
      // Veiling glare of the sun: a flat golden streak when it is low, a small white one when it is high.
      if (vSun > 0.) {
        vec2 d = (vUv - uSun.xy) * vec2(uAspect, 1.);
        float r = length(d * vec2(1., 1. + 1.6 * uWarm));
        vec3 tint = mix(vec3(1., .88, .72), vec3(1., .52, .18), uWarm);
        c += vSun * tint * (.022 * exp(-r * 5.) + .28 * exp(-r * 22.) + .22 * uWarm * exp(-abs(d.y) * 120.) * exp(-abs(d.x) * 5.));
      }
      // Slightly lifted, barely cool shadows against warm lights.
      float l = dot(c, vec3(.2126, .7152, .0722));
      c = mix(vec3(l), c, 1.05) + vec3(.0010, .0018, .0042) * (1. - smoothstep(0., .2, l));
      vec2 q = vUv - .5;
      c *= 1. - uVignette * smoothstep(.12, .62, dot(q, q) * 1.25);
      c = max(c, 0.) * uExposure;
      // Slopes and paint that face a low sun come out nearly as bright as Mira's amber subtitles and lose their detail:
      // hold warm brights back, but not lamps and the sun, which are far brighter, nor anything cyan.
      float b = dot(c, vec3(.2126, .7152, .0722)), warmth = smoothstep(.0, .3, (c.r - c.b) / max(c.r, 1e-4));
      c /= 1. + uShoulder * max(b - .2, 0.) * warmth * (1. - smoothstep(2., 7., b));
      // ACES turns a bright orange yellow. Sunlit paint keeps most of its hue instead: its brightest channel sets the
      // tone and the others follow in proportion. Lamps, sparks and the sun, far brighter, still burn out to white.
      float m = max(c.r, max(c.g, c.b));
      c = mix(aces(c), c / max(m, 1e-4) * aces(vec3(m)), uHue * smoothstep(.2, .9, m) * (1. - smoothstep(3.5, 9., m)));
      c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
      c = mix(c, c * c * (3. - 2. * c), uContrast);
      // A memory: one amber ink on warm black, with the grain of an old recording.
      if (uAmber > 0.) c = mix(c, mix(vec3(.05, .03, .015), vec3(1.05, .80, .46), dot(c, vec3(.3, .6, .1))) + (rnd(floor(gl_FragCoord.xy / 1.5) + fract(uT) * 37.) - .5) * .07, uAmber);
      c += (rnd(gl_FragCoord.xy + fract(uT) * 61.) - .5) * uGrain; // also hides banding in the dark sky
      gl_FragColor = vec4(c, 1.);
    }`,
});
const gradeQuad = new FullScreenQuad(grade);

/** The picture of a set with lights of its own (render/stage.ts): no sun, so no glare and no hold on sunlit paint. */
export interface Look {
  exposure: number;
  /** 0..1: how far the picture is a memory, in amber */
  amber: number;
  bloom: number;
  bloomThreshold: number;
  /** it is the plain itself, seen by another camera: the light, glare and exposure of the hour; `exposure` only multiplies it, and `amber` lies on top */
  plain?: boolean;
}

/** The buffers of one picture size. */
class Chain {
  readonly buffer: THREE.WebGLRenderTarget;
  readonly bloom: Bloom;
  private w = 0;
  private h = 0;
  private scale = 0;
  constructor(samples: number) {
    this.buffer = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples, generateMipmaps: false });
    this.bloom = new Bloom();
  }
  fit(w: number, h: number, scale: number): void {
    if (w === this.w && h === this.h && scale === this.scale) return;
    this.w = w;
    this.h = h;
    this.scale = scale;
    this.buffer.setSize(w, h);
    this.bloom.setSize(Math.max(64, w * scale), Math.max(64, h * scale));
  }
  setSamples(n: number): void {
    if (this.buffer.samples === n) return;
    this.buffer.samples = n;
    this.buffer.dispose(); // three.js makes it again, with the new sample count, on the next frame
  }
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, to: THREE.WebGLRenderTarget | null, photo: boolean, look?: Look): void {
    const r = getRenderer(), u = grade.uniforms, own = look?.plain ? undefined : look;
    this.bloom.strength = own ? own.bloom : GRADE.bloom;
    this.bloom.materialHighPassFilter.uniforms.luminosityThreshold!.value = own ? own.bloomThreshold : GRADE.bloomThreshold;
    r.setRenderTarget(this.buffer);
    r.render(scene, cam);
    this.bloom.draw(r, this.buffer.texture);
    u.tScene!.value = this.buffer.texture;
    u.tBloom!.value = this.bloom.result;
    u.uAspect!.value = this.w / this.h;
    u.uExposure!.value = own ? own.exposure : light.exposure * light.hold * (look?.exposure ?? 1);
    u.uAmber!.value = look ? look.amber : 0;
    u.uShoulder!.value = own ? 0 : GRADE.shoulder;
    u.uWarm!.value = light.warm;
    u.uContrast!.value = own ? GRADE.contrast : lerp(GRADE.contrast, GRADE.contrastNoon, light.high);
    u.uVignette!.value = photo ? GRADE.photoVignette : GRADE.vignette;
    u.uGrain!.value = photo ? 0 : GRADE.grain;
    u.uT!.value = RM ? 0 : Math.floor(performance.now() / 42) / 24;
    if (own) (u.uSun!.value as THREE.Vector4).set(0, 0, 0, 0);
    else aimGlare(cam);
    r.setRenderTarget(to);
    gradeQuad.render(r);
    r.setRenderTarget(null);
  }
  dispose(): void {
    this.buffer.dispose();
    this.bloom.dispose();
  }
}

const p = new THREE.Vector3(), look = new THREE.Vector3();
/** Where the sun stands in the picture; the glare fades as it leaves the frame. */
function aimGlare(cam: THREE.PerspectiveCamera): void {
  const sun = grade.uniforms.uSun!.value as THREE.Vector4;
  p.setFromMatrixPosition(cam.matrixWorld).addScaledVector(SUN_DIR, 500).project(cam);
  const ahead = cam.getWorldDirection(look).dot(SUN_DIR) > 0.1, out = Math.max(Math.abs(p.x), Math.abs(p.y));
  sun.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, ahead ? light.day * (1 - smooth(0.98, 1.06, out)) : 0, 0);
  grade.uniforms.uSunR!.value = 0.0075 / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));
}

/* ---------- the screen ---------- */
const live: Live = { ratio: 0, bloomScale: tier.bloomScale, samples: tier.samples, shadowEvery: tier.shadowEvery };
let chain: Chain | null | undefined, frame = 0;

/** null: no float buffers here (or ?post=off), draw straight to the screen. */
function screenChain(r: THREE.WebGLRenderer): Chain | null {
  if (chain === undefined) {
    const ok = (r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float')) && new URLSearchParams(location.search).get('post') !== 'off';
    chain = ok ? new Chain(live.samples) : null;
    r.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());
    r.domElement.addEventListener('webglcontextrestored', resetEnvironment); // three.js restores everything else
  }
  return chain;
}
/** False on devices that draw without the float buffer (memory-photo.ts then copies the photo from the canvas). */
export const hasChain = (): boolean => !!screenChain(getRenderer());

/** Draw one frame to the screen. `shadows` forces the shadow map to be redrawn (true) or kept (false). own: the look of another set than the Moon. */
export function renderFrame(scene: THREE.Scene, cam: THREE.PerspectiveCamera, shadows?: boolean, own?: Look): void {
  const r = getRenderer(), c = screenChain(r);
  r.info.reset();
  if (!own || own.plain) updateEnvironment(r);
  // While Bolt runs or the sun moves the map follows closely; otherwise only idle motion changes it.
  const every = shadowState.moved ? Math.min(2, Math.max(1, live.shadowEvery - 2)) : live.shadowEvery * 3;
  if (shadows ?? frame++ % every === 0) {
    r.shadowMap.needsUpdate = true;
    shadowState.moved = false;
  }
  if (c) {
    c.fit(r.domElement.width, r.domElement.height, live.bloomScale);
    c.render(scene, cam, null, false, own);
  } else {
    r.toneMappingExposure = own && !own.plain ? own.exposure : light.exposure * light.hold * (own?.exposure ?? 1);
    r.render(scene, cam);
  }
}

/**
 * Behind the loading screen: build every shader and upload every texture and buffer the chapter will use, hidden things
 * included, so that nothing stops the game when it first appears. (Repairs, sparks, the test fire, Bolt himself.)
 */
export async function warmUp(scene: THREE.Scene, cam: THREE.PerspectiveCamera): Promise<void> {
  updateEnvironment(getRenderer());
  await buildShaders(scene, cam, scene);
  uploadScene(scene, cam);
  markShadowsDirty();
}

/** Build the shaders of `what` as it will look in `scene`; the browser does it in the background. */
export async function buildShaders(what: THREE.Object3D, cam: THREE.PerspectiveCamera, scene: THREE.Scene): Promise<void> {
  const r = getRenderer(), c = screenChain(r);
  r.setRenderTarget(c && c.buffer); // its size does not matter, its format is part of every shader
  const built = r.compileAsync(what, cam, scene);
  r.setRenderTarget(null);
  await Promise.race([built, new Promise((done) => setTimeout(done, 15000))]);
}

/** Draw everything in a scene once into the picture's buffer, hidden things included: that brings it all to the GPU. */
export function uploadScene(scene: THREE.Scene, cam: THREE.PerspectiveCamera): void {
  const r = getRenderer(), c = screenChain(r);
  const was: [THREE.Object3D, boolean, boolean][] = [], casters: [THREE.Object3D, THREE.Object3D['onBeforeShadow'] | null][] = [];
  scene.traverse((o) => {
    was.push([o, o.visible, o.frustumCulled]);
    o.visible = true;
    o.frustumCulled = false;
    // three.js draws all casters with one shared material and picks its shader anew only when it notices a change, which
    // depends on what was drawn before: here every caster asks for the shader it needs
    if (o.castShadow) {
      const before = Object.hasOwn(o, 'onBeforeShadow') ? o.onBeforeShadow : null;
      casters.push([o, before]);
      o.onBeforeShadow = (...a) => {
        before?.apply(o, a);
        a[5].needsUpdate = true;
      };
    }
  });
  r.shadowMap.needsUpdate = true;
  r.setRenderTarget(c && c.buffer);
  r.render(scene, cam);
  r.setRenderTarget(null);
  for (const [o, visible, culled] of was) {
    o.visible = visible;
    o.frustumCulled = culled;
  }
  for (const [o, before] of casters) {
    if (before) o.onBeforeShadow = before;
    else delete (o as Partial<THREE.Object3D>).onBeforeShadow;
  }
}

/** One picture of w x h pixels through the same chain, as a canvas. Needs hasChain(). */
export function renderPhoto(scene: THREE.Scene, cam: THREE.PerspectiveCamera, w: number, h: number): HTMLCanvasElement {
  const r = getRenderer(), shot = new Chain(tier.samples), out = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
  updateEnvironment(r);
  r.shadowMap.needsUpdate = true;
  shot.fit(w, h, tier.bloomScale);
  shot.render(scene, cam, out, true);
  const px = new Uint8Array(w * h * 4);
  r.readRenderTargetPixels(out, 0, 0, w, h, px);
  shot.dispose();
  out.dispose();
  markShadowsDirty(); // the map now shows the photo's place
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = w;
  c.height = h;
  const im = g.createImageData(w, h), row = w * 4;
  for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * row, (h - y) * row), y * row); // GL rows run upwards
  g.putImageData(im, 0, 0);
  return c;
}

const slow = governor();
/** Feed the real duration of each played frame (ms); steps the quality down while frames stay slow. */
export function governFrame(ms: number): void {
  if (tierFixed) return;
  const r = getRenderer();
  live.ratio = r.getPixelRatio();
  const next = slow(ms, live);
  if (!next) return;
  if (next.ratio !== live.ratio) r.setPixelRatio(next.ratio);
  if (chain) chain.setSamples(next.samples);
  Object.assign(live, next);
}
/** The settings in use, for the debug hooks. */
export const liveQuality = (): Readonly<Live> => ({ ...live, ratio: getRenderer().getPixelRatio() });
