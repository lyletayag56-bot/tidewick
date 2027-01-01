// Skies: volumetric clouds are marched once per map into a panorama, which is also turned into the reflection map.
import * as THREE from 'three';
import { COMMON } from './shaders.js';
export const SKYCOL = /* glsl */`uniform vec3 uTop, uMid, uHor, uCloud, uCloudD; uniform vec4 uSkyP; uniform sampler2D uPano; // uSkyP: stars, cover, aurora, storm
vec3 skyBase(vec3 d) { float y = max(d.y, 0.); vec3 c = mix(uHor, uMid, smoothstep(0., .20, y)); c = mix(c, uTop, smoothstep(.10, .70, y)); float s = sat(dot(d, uSunDir)); return c + uFogSun * (pow(s, 6.) * .22 + pow(s, 48.) * .55) * (1. - uSkyP.w * .85); }
vec2 panoUv(vec3 d) { return vec2(atan(d.x, d.z) * .15915494 + .5, sqrt(asin(clamp(d.y, 0., 1.)) * .63661977)); }
vec4 clouds(vec3 d) { vec4 k = textureLod(uPano, panoUv(d), 0.); return k * smoothstep(-.004, .012, d.y); }`;
const MARCH = /* glsl */`varying vec2 vUv; uniform sampler2D uNz; uniform int uSteps; uniform vec2 uShift; ${SKYCOL}
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 u = i.xy + vec2(37., 239.) * i.z + f.xy; vec2 rg = textureLod(uNz, (u + .5) / 256., 0.).xy; return mix(rg.x, rg.y, f.z); }
const float RE = 760., CB = 1.15, CT = 5.4;
float shell(vec3 d, float h) { float b = RE * d.y; return -b + sqrt(b * b + 2. * RE * h + h * h); }
float dens(vec3 p, bool fine) {
  float al = length(p + vec3(0., RE, 0.)) - RE, h = (al - CB) / (CT - CB); if (h <= 0. || h >= 1.) return 0.;
  vec2 q = p.xz + uShift; float big = n3(vec3(q * .085, 1.5)) * .58 + n3(vec3(q * .23, 5.5)) * .42, cv = uSkyP.y;
  float c = (big - (1.02 - cv * .52)) * 4.2; c = min(c, .62 + .5 * cv); if (c < -.75) return 0.;
  vec3 w = vec3(q.x, al * 1.15, q.y); float a = n3(w * .62) * .50 + n3(w * 1.37 + 3.1) * .27; if (fine) { a += n3(w * 2.9 + 7.7) * .145; a += n3(w * 6.1 + 1.3) * .075; a += n3(w * 13. + 4.) * .03; } else a += .125;
  float d = c - h * 2.15 + (a - .5) * 2.5; d *= smoothstep(0., .05, h); return clamp(d * 2.6, 0., 1.);
}
void main() {
  float e = vUv.y * vUv.y * 1.5707963, a = (vUv.x - .5) * 6.2831853; vec3 d = vec3(sin(a) * cos(e), sin(e), cos(a) * cos(e));
  float t0 = shell(d, CB), t1 = shell(d, CT); t1 = min(t1, t0 + 34.); if (t0 > 95.) { gl_FragColor = vec4(0.); return; }
  float N = float(uSteps), st = (t1 - t0) / N, t = t0 + st * fract(hash12(gl_FragCoord.xy) + .0), T = 1., mu = dot(d, uSunDir); vec3 C = vec3(0.); float dep = 0., dw = 0.;
  float ph = mix(.62, 1., pow(sat(mu * .5 + .5), 1.5)) + pow(sat(mu), 9.) * .85;
  for (int i = 0; i < 160; i++) { if (i >= uSteps || T < .02) break; vec3 p = d * t; float k = dens(p, true);
    if (k > .01) { float s = 0., ls = .16; vec3 q = p; for (int j = 0; j < 6; j++) { q += uSunDir * ls; s += dens(q, j < 2) * ls; ls *= 1.55; } float al = (length(p + vec3(0., RE, 0.)) - RE - CB) / (CT - CB);
      float lit = exp(-s * 1.9) * .82 + exp(-s * .42) * .24, pw = 1. - exp(-k * 3.5 - s * 2.); vec3 sh = mix(uCloudD * .72, uCloudD * 1.18, sat(al * 1.7)); sh = mix(sh, uHor * .55, sat(.16 - al) * 1.4 * (1. - uSkyP.w));
      vec3 c = sh + uCloud * lit * mix(.45, 1., pw) * ph; float x = exp(-k * st * 3.1); C += T * (1. - x) * c; dw += T * (1. - x) * t; dep += T * (1. - x); T *= x; }
    t += st; }
  float A = 1. - T, D = dep > 0. ? dw / dep : t0; vec3 hz = skyBase(d); float f = 1. - exp(-pow(D / 58., 1.8)); C = mix(C, hz * A, f * .92); A *= mix(1., .5, f * f);
  gl_FragColor = vec4(C, A);
}`;
const ENVF = /* glsl */`varying vec2 vUv; ${SKYCOL}
void main() { float a = (vUv.x - .5) * 6.2831853, e = (vUv.y - .5) * 3.1415927; vec3 d = vec3(sin(a) * cos(e), sin(e), cos(a) * cos(e)); vec3 u = vec3(d.x, max(d.y, .004), d.z); vec3 c = skyBase(u); vec4 k = clouds(normalize(u)); c = c * (1. - k.a) + k.rgb;
  if (uSkyP.z > 0.) c += vec3(.08, .85, .5) * uSkyP.z * exp(-abs(d.y - .45) * 5.) * .6;
  vec3 g = uGndAmb * 1.15 + uSunCol * vec3(.10, .09, .085); c = mix(c, mix(g, uHor * .5 + g * .35, smoothstep(-.35, -.02, d.y)), smoothstep(.015, -.03, d.y)); gl_FragColor = vec4(min(c, vec3(9.)), 1.); }`;
let nz = null; function noiseTex() { if (nz) return nz; const n = 256, a = new Uint8Array(n * n), d = new Uint8Array(n * n * 4); let s = 91; for (let i = 0; i < a.length; i++) { s = (s * 16807) % 2147483647; a[i] = s >> 8 & 255; } for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (x + y * n) * 4; d[o] = a[x + y * n]; d[o + 1] = a[(x + 37 & 255) + (y + 239 & 255) * n]; } nz = new THREE.DataTexture(d, n, n); nz.wrapS = nz.wrapT = THREE.RepeatWrapping; nz.minFilter = nz.magFilter = THREE.LinearFilter; nz.needsUpdate = true; return nz; }
export function skyUniforms(env) { const v = (a) => ({ value: new THREE.Vector3(...a) }); return { uTop: v(env.top), uMid: v(env.mid), uHor: v(env.hor), uCloud: v(env.cloud), uCloudD: v(env.cloudD), uSkyP: { value: new THREE.Vector4(env.stars, env.cover, env.aurora || 0, env.storm || 0) }, uPano: { value: null } }; }
export function bakeSky(E, sky, env) { // drawn in strips so that no single draw call keeps a slow GPU busy for long
  const r = E.r, [w, steps] = E.q.sky || [2048, 72], h = w / 4, VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', M = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: COMMON + fs, uniforms: { ...E.U, ...sky, ...u }, depthTest: false, depthWrite: false });
  E.panoRT?.dispose(); const p = E.panoRT = new THREE.WebGLRenderTarget(w, h, { type: E.type, depthBuffer: false, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }), m = M(MARCH, { uNz: { value: noiseTex() }, uSteps: { value: steps }, uShift: { value: new THREE.Vector2(...(env.shift || [0, 0])) } }), n = w > 1024 ? 12 : 2; m.uniforms.uPano = { value: null };
  for (let i = 0; i < n; i++) { const y0 = Math.floor(h * i / n), y1 = Math.floor(h * (i + 1) / n); p.scissorTest = true; p.scissor.set(0, y0, w, y1 - y0); E.pass(m, p); r.getContext().flush(); } p.scissorTest = false; m.dispose(); sky.uPano.value = p.texture;
  const e = M(ENVF, {}); E.pass(e, E.envRT); e.dispose(); r.setRenderTarget(null);
}
