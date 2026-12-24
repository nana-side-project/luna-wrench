// Post-processing: bloom, then one grading pass (sun glare, foreground softness, tone mapping, vignette, grain).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SUN_DIR } from './layout';
import type { Tier } from './quality';

const ACROSS = new THREE.Vector2(1, 0), DOWN = new THREE.Vector2(0, 1);

/**
 * The addon ends by drawing the bloom back into the multisampled scene buffer, which costs phones a second load and resolve of
 * that buffer. This version stops at its own composite; the grading pass adds `result`.
 */
class Bloom extends UnrealBloomPass {
  private quad = new FullScreenQuad();
  get result(): THREE.Texture { return this.renderTargetsHorizontal[0]!.texture; }
  override render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget): void {
    const draw = (material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget): void => {
      this.quad.material = material;
      renderer.setRenderTarget(to);
      renderer.clear();
      this.quad.render(renderer);
    };
    const bright = this.materialHighPassFilter.uniforms;
    bright.tDiffuse!.value = read.texture;
    bright.luminosityThreshold!.value = this.threshold;
    draw(this.materialHighPassFilter, this.renderTargetBright);
    let from = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) {
      const blur = this.separableBlurMaterials[i]!, h = this.renderTargetsHorizontal[i]!, v = this.renderTargetsVertical[i]!;
      blur.uniforms.colorTexture!.value = from.texture;
      blur.uniforms.direction!.value = ACROSS;
      draw(blur, h);
      blur.uniforms.colorTexture!.value = h.texture;
      blur.uniforms.direction!.value = DOWN;
      draw(blur, v);
      from = v;
    }
    const mix = this.compositeMaterial.uniforms;
    mix.bloomStrength!.value = this.strength;
    mix.bloomRadius!.value = this.radius;
    draw(this.compositeMaterial, this.renderTargetsHorizontal[0]!);
  }
}

export interface Post {
  render(t: number): void;
  resize(w: number, h: number, pr: number, bloomScale: number): void;
  setSamples(n: number): void;
  bloom: UnrealBloomPass;
  grade: THREE.ShaderMaterial;
  buffer: THREE.WebGLRenderTarget;
}

export function buildPost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, tier: Tier): Post {
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: tier.samples }));
  const buffer = composer.readBuffer; // no pass swaps, so this is the only buffer that is ever drawn to
  buffer.depthTexture = new THREE.DepthTexture(4, 4);
  const bloom = new Bloom(new THREE.Vector2(4, 4), 0.12, 0.5, 1.5);
  const grade = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null }, tBloom: { value: bloom.result }, uSun: { value: new THREE.Vector4() }, uAspect: { value: 1.8 }, uT: { value: 0 }, uPx: { value: new THREE.Vector2() },
      tDepth: { value: buffer.depthTexture }, uClip: { value: new THREE.Vector2(camera.near, camera.far) },
    },
    defines: { TAPS: tier.blurTaps },
    depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      varying vec2 vUv; uniform sampler2D tDiffuse, tBloom; uniform vec4 uSun; uniform float uAspect, uT; uniform vec2 uPx, uClip; uniform sampler2D tDepth;
      float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      // 0 in focus .. 1 fully soft: only things closer than about 6.5 m, which is just the rocks at the lower edge.
      float soft(vec2 uv){
        float d = texture2D(tDepth, uv).x;
        float z = uClip.x * uClip.y / (uClip.y - d * (uClip.y - uClip.x));
        return smoothstep(7.1, 6.0, z);
      }
      void main(){
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        // Out-of-focus foreground. A soft sample spreads over its sharp neighbours; a sharp one never bleeds into anything.
        if (vUv.y < .32) {
          float here = soft(vUv), turn = rnd(gl_FragCoord.xy) * .7; // a little jitter hides the pattern of the taps
          vec3 s = c;
          for (int i = 0; i < TAPS; i++) {
            float a = float(i) * 2.39996 + turn, r = sqrt((float(i) + .7) / float(TAPS));
            vec2 uv = vUv + vec2(cos(a), sin(a)) * r * (TAPS < 12 ? 7. : 10.) * uPx;
            s += mix(c, min(texture2D(tDiffuse, uv).rgb, 7.), smoothstep(-.12, .12, max(soft(uv), here) - r) * step(.01, max(soft(uv), here)));
          }
          c = s / float(TAPS + 1);
        }
        c += texture2D(tBloom, vUv).rgb;
        // Veiling glare of the low sun.
        vec2 d = (vUv - uSun.xy) * vec2(uAspect, 1.);
        float r = length(d * vec2(1., 3.)); // flat along the horizon
        vec3 g = vec3(1., .42, .10) * .02 * exp(-r * 6.5);
        g += vec3(1., .45, .12) * .30 * exp(-abs(d.y) * 130.) * exp(-abs(d.x) * 5.);
        g += vec3(1., .55, .20) * .25 * exp(-r * 24.);
        c += g * uSun.z;
        // Cool, slightly lifted shadows against warm lights.
        float l = dot(c, vec3(.2126, .7152, .0722));
        c = mix(vec3(l), c, 1.06);
        c += vec3(.0006, .0026, .0116) * (1. - smoothstep(0., .2, l));
        vec2 q = vUv - .5;
        c *= 1. - .62 * smoothstep(.12, .62, dot(q, q) * 1.25);
        gl_FragColor = vec4(max(c, 0.), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 o = clamp(gl_FragColor.rgb, 0., 1.);
        gl_FragColor.rgb = mix(o, o * o * (3. - 2. * o), .35); // mild S-curve
        gl_FragColor.rgb += (rnd(gl_FragCoord.xy + fract(uT) * 61.) - .5) * .022;
      }`,
  });
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  const last = new ShaderPass(grade);
  last.needsSwap = false;
  composer.addPass(last);

  const p = new THREE.Vector3(), look = new THREE.Vector3();
  return {
    bloom, grade, buffer,
    render(t) {
      p.copy(camera.position).addScaledVector(SUN_DIR, 500).project(camera);
      const ahead = camera.getWorldDirection(look).dot(SUN_DIR) > 0.1;
      (grade.uniforms.uSun!.value as THREE.Vector4).set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, ahead ? 1 : 0, 0);
      grade.uniforms.uT!.value = Math.floor(t * 24) / 24;
      composer.render(0);
    },
    setSamples(n) {
      buffer.samples = n;
      buffer.dispose(); // three.js makes it again, with the new sample count, on the next frame
    },
    resize(w, h, pr, bloomScale) {
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
      bloom.setSize(w * pr * bloomScale, h * pr * bloomScale);
      grade.uniforms.uAspect!.value = w / h;
      (grade.uniforms.uPx!.value as THREE.Vector2).set(1 / h / (w / h), 1 / h);
    },
  };
}
