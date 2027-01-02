// Frame orchestration: lamp map, shadow map, all views in one HDR pass, then contact shadows, light shafts, bloom and grade.
import * as THREE from 'three';
import { COMMON } from './shaders.js';
import { makeTextures } from './textures.js';

const FSQ = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const quadScene = new THREE.Scene(), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; quadScene.add(quad);
const DEPTH = /* glsl */`uniform sampler2D tD; uniform vec4 uR, uP; uniform vec2 uLim; // uR: view rectangle in uv, uP: 1/P00, 1/P11, near, far
float zAt(vec2 q) { float d = texture2D(tD, uR.xy + clamp(q, uLim, 1. - uLim) * uR.zw).r; return uP.z * uP.w / (uP.w - d * (uP.w - uP.z)); }
vec3 posAt(vec2 q) { float z = zAt(q); return vec3((q * 2. - 1.) * uP.xy * z, -z); }`;

export class Engine {
  constructor(canvas, opt = {}) {
    this.r = new THREE.WebGLRenderer({ canvas, ...(opt.context ? { context: opt.context } : {}), antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opt.preserve });
    this.r.autoClear = false; this.r.outputColorSpace = THREE.LinearSRGBColorSpace; this.r.toneMapping = THREE.NoToneMapping; this.r.info.autoReset = false;
    this.hdr = !!this.r.extensions.get('EXT_color_buffer_float') || !!this.r.extensions.get('EXT_color_buffer_half_float'); this.r.extensions.get('OES_texture_float_linear'); this.type = this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.scene = new THREE.Scene(); this.shadowScene = new THREE.Scene(); this.staticShadow = new THREE.Scene(); this.staticDirty = true; this.lightScene = new THREE.Scene(); this.nothing = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = true;
    this.q = { scale: 1, msaa: 4, shadow: 2048, taps: 10, ssao: 12, vol: 14, bloom: true, grass: 1, tex: 1024, sky: [2048, 72], sharp: 0.55, ...opt.quality };
    const v3 = (x, y, z) => ({ value: new THREE.Vector3(x, y, z) }), T = makeTextures(this.r, this.q.tex, this.q.tex >> 1); this.tex = T;
    this.U = { uSunDir: v3(0.4, 0.7, 0.5), uSunCol: v3(2, 1.8, 1.5), uSkyAmb: v3(0.5, 0.6, 0.9), uGndAmb: v3(0.35, 0.28, 0.4), uFogCol: v3(0.6, 0.6, 0.8), uFogSun: v3(1, 0.8, 0.6), uInk: v3(0.03, 0.015, 0.06), uFogP: { value: new THREE.Vector4(0.008, 0.08, 0, 1) }, uTime: { value: 0 }, uWater: { value: -99 }, uWet: { value: 1 }, uFlash: { value: 0 }, uNear: { value: 1 }, uRect: { value: new THREE.Vector4(-50, -50, 0.01, 0.01) },
      uShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uShadowT: { value: new THREE.Vector2(1 / 2048, 1) }, uLight: { value: null }, uLightK: { value: 1 }, uDet: { value: T.det }, uLeaf: { value: T.lf }, uLeafN: { value: this.q.tex }, uA2C: { value: this.q.msaa ? 1 : 0 }, uEnv: { value: null }, uEnvK: { value: 1 }, uEnvR: { value: 0 }, uTaps: { value: this.q.taps }, uAir: v3(1, 1, 1) };
    this.envRT = new THREE.WebGLRenderTarget(1024, 512, { type: this.type, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping }); this.U.uEnv.value = this.envRT.texture; { const m = new THREE.ShaderMaterial({ vertexShader: FSQ, depthTest: false, depthWrite: false, fragmentShader: `varying vec2 vUv; float box(vec2 c, vec2 h) { vec2 d = abs(vUv - c) - h; return smoothstep(.05, -.02, max(d.x, d.y)); } void main() { float y = vUv.y; vec3 c = mix(vec3(.20, .16, .15), vec3(.42, .52, .70), smoothstep(.35, .75, y)); c += vec3(3.4, 3.0, 2.4) * box(vec2(.38, .70), vec2(.07, .10)) + vec3(1.0, 1.4, 2.0) * box(vec2(.74, .60), vec2(.05, .18)) + vec3(1.2) * box(vec2(.05, .8), vec2(.10, .06)); gl_FragColor = vec4(c, 1.); }` }); this.pass(m, this.envRT); this.studioRT = new THREE.WebGLRenderTarget(512, 256, { type: this.type, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping }); this.pass(m, this.studioRT); m.dispose(); } // a plain studio for the portraits; each map bakes its own sky over it
    this.lightRT = new THREE.WebGLRenderTarget(512, 512, { type: this.type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.U.uLight.value = this.lightRT.texture;
    this.lightCam = new THREE.OrthographicCamera(-50, 50, 50, -50, 0, 200); this._lights();
    this.sunCam = new THREE.OrthographicCamera(-50, 50, 50, -50, 1, 240); this._shadowRT();
    this.cams = Array.from({ length: 4 }, () => new THREE.PerspectiveCamera(60, 1, 0.15, 420)); this.dof = null;
    this._post(); this.w = this.h = 0;
  }
  // full-screen pass; with a rectangle (0..1, origin bottom left) it only touches that part of the target
  pass(mat, rt, rect) { const r = this.r; if (rt && rect) { const [x, y, w, h] = rect, X = Math.round(x * rt.width), Y = Math.round(y * rt.height), W = Math.max(1, Math.round((x + w) * rt.width) - X), H = Math.max(1, Math.round((y + h) * rt.height) - Y); rt.viewport.set(X, Y, W, H); rt.scissor.set(X, Y, W, H); rt.scissorTest = true; } quad.material = mat; r.setRenderTarget(rt); r.render(quadScene, quadCam); if (rt && rect) { rt.viewport.set(0, 0, rt.width, rt.height); rt.scissorTest = false; } }
  _shadowRT() { const n = this.q.shadow; this.shadowRT?.dispose(); if (!n) { this.U.uShadowT.value.y = 0; return; } const d = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; this.shadowRT = new THREE.WebGLRenderTarget(n, n, { depthTexture: d, depthBuffer: true, generateMipmaps: false }); this.U.uShadow.value = d; this.U.uShadowT.value.set(1 / n, 1); const d2 = d.clone(); d2.compareFunction = THREE.LessEqualCompare; this.staticRT?.dispose(); this.staticRT = new THREE.WebGLRenderTarget(n, n, { depthTexture: d2, depthBuffer: true, generateMipmaps: false }); this.staticDirty = true; this.blitOk = false; for (const t of [this.shadowRT, this.staticRT]) { this.r.setRenderTarget(t); this.r.clear(true, true, false); } this.r.setRenderTarget(null); }
  _lights() { // additive discs drawn from above: cheap unlimited lamps
    const cap = 420; this.lightData = new Float32Array(cap * 8); const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(2, 2); g.index = p.index; g.setAttribute('position', p.attributes.position);
    const ib = new THREE.InstancedInterleavedBuffer(this.lightData, 8); ib.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('aC', new THREE.InterleavedBufferAttribute(ib, 4, 4)); this.lightBuf = ib; this.lightGeo = g; this.nLights = 0;
    const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uRect: this.U.uRect }, vertexShader: 'uniform vec4 uRect; attribute vec4 aP, aC; varying vec2 v; varying vec3 c; void main() { v = position.xy; c = aC.rgb; vec2 p = (aP.xz + position.xy * aP.w - uRect.xy) * uRect.zw; gl_Position = vec4(p * 2. - 1., 0., 1.); }', side: THREE.DoubleSide, fragmentShader: 'varying vec2 v; varying vec3 c; void main() { float d = 1. - min(1., dot(v, v)); gl_FragColor = vec4(c * d * d * (.35 + .65 * d), 1.); }' });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; this.lightScene.add(mesh);
  }
  light(x, z, r, cr, cg, cb, k = 1) { if (this.nLights >= 420) return; const o = this.nLights++ * 8, d = this.lightData; d[o] = x; d[o + 2] = z; d[o + 3] = r; d[o + 4] = cr * k; d[o + 5] = cg * k; d[o + 6] = cb * k; }
  setBounds(x0, z0, x1, z1, y0 = -4, y1 = 16) { // light map and shadow frustum cover this rectangle
    this.U.uRect.value.set(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0)); this.bounds = [x0, y0, z0, x1, y1, z1]; this.sun();
  }
  sun() { // fit the sun camera to the bounds
    const [x0, y0, z0, x1, y1, z1] = this.bounds, d = this.U.uSunDir.value.normalize(), c = this.sunCam, m = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2); c.position.copy(m).addScaledVector(d, 120); c.up.set(0, 1, 0.001); c.lookAt(m); c.updateMatrixWorld(); const I = c.matrixWorldInverse, v = new THREE.Vector3(), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < 8; i++) { v.set(i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0).applyMatrix4(I); v.toArray().forEach((q, k) => { lo[k] = Math.min(lo[k], q); hi[k] = Math.max(hi[k], q); }); }
    c.left = lo[0]; c.right = hi[0]; c.bottom = lo[1]; c.top = hi[1]; c.near = Math.max(0.5, -hi[2] - 2); c.far = -lo[2] + 2; c.updateProjectionMatrix(); this.U.uShadowM.value.multiplyMatrices(c.projectionMatrix, I); this.staticDirty = true;
  }
  _post() {
    const u = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }])), M = (f, U) => new THREE.ShaderMaterial({ vertexShader: FSQ, fragmentShader: 'precision highp float; varying vec2 vUv;\n' + f, uniforms: U, depthTest: false, depthWrite: false }), V2 = () => new THREE.Vector2(), V4 = () => new THREE.Vector4(0, 0, 1, 1);
    this.mDown = M(/* glsl */`uniform sampler2D t; uniform vec2 px; uniform float first; vec4 S(vec2 o) { vec3 c = min(texture2D(t, vUv + o).rgb, vec3(24.)); float w = first > .5 ? 1. / (1. + max(c.r, max(c.g, c.b))) : 1.; return vec4(c * w, w); }
      void main() { vec4 c = S(vec2(0.)) * 4. + S(px) + S(-px) + S(vec2(px.x, -px.y)) + S(vec2(-px.x, px.y)); c.rgb /= c.a; if (first > .5 && first < 1.5) { float l = max(c.r, max(c.g, c.b)), k = max(0., l - 1.15); k = k * k / (k + .9); c.rgb *= k / max(l, 1e-3); } gl_FragColor = vec4(c.rgb, 1.); }`, u({ t: null, px: V2(), first: 0 }));
    this.mUp = M(/* glsl */`uniform sampler2D t; uniform vec2 px; uniform float k; void main() { vec3 c = vec3(0.); c += texture2D(t, vUv + vec2(-px.x * 2., 0.)).rgb + texture2D(t, vUv + vec2(px.x * 2., 0.)).rgb + texture2D(t, vUv + vec2(0., px.y * 2.)).rgb + texture2D(t, vUv + vec2(0., -px.y * 2.)).rgb; c += 2. * (texture2D(t, vUv + px).rgb + texture2D(t, vUv - px).rgb + texture2D(t, vUv + vec2(px.x, -px.y)).rgb + texture2D(t, vUv + vec2(-px.x, px.y)).rgb); gl_FragColor = vec4(c / 12. * k, 1.); }`, u({ t: null, px: V2(), k: 1 })); this.mUp.blending = THREE.CustomBlending; this.mUp.blendSrc = this.mUp.blendDst = THREE.OneFactor; this.mUp.transparent = true;
    // contact shadows at two radii: a tight one that seats things on the ground and a wide one for corners
    this.mAO = M(DEPTH + /* glsl */`uniform int uN; float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      void main() { vec2 q = vUv; vec3 p = posAt(q); float z = -p.z; if (z > 90.) { gl_FragColor = vec4(1., z, 0., 1.); return; }
        vec2 e = uLim * 2.; vec3 r = posAt(q + vec2(e.x, 0.)) - p, l = p - posAt(q - vec2(e.x, 0.)), t = posAt(q + vec2(0., e.y)) - p, b = p - posAt(q - vec2(0., e.y)); vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
        float a = ign(gl_FragCoord.xy) * 6.2831853, o = 0., N = float(uN); vec2 k = .5 / (uP.xy * z);
        for (int i = 0; i < 24; i++) { if (i >= uN) break; float R = (i & 1) == 0 ? .34 : 1.35; float an = a + float(i) * 2.3999632, s = sqrt((float(i) + .5) / N); vec2 of = vec2(cos(an), sin(an)) * min(R * k, vec2(.16)) * s; vec3 v = posAt(q + of) - p; float d = length(v); o += max(0., dot(v, n) / max(d, .001) - .10 - .0012 * z) * smoothstep(R * 1.25, R * .15, d) * (R < 1. ? 1.15 : 1.); }
        gl_FragColor = vec4(mix(clamp(1. - o / N * 2.7, 0., 1.), 1., smoothstep(45., 90., z)), z, 0., 1.); }`, u({ tD: null, uR: V4(), uP: V4(), uLim: V2(), uN: 12 }));
    this.mBlur = M(/* glsl */`uniform sampler2D t; uniform vec2 px; void main() { vec4 c = texture2D(t, vUv); float s = c.r, w = 1.; for (int i = 1; i <= 3; i++) for (float k = -1.; k < 2.; k += 2.) { vec4 q = texture2D(t, vUv + px * float(i) * k); float g = exp(-float(i * i) * .16) * max(0., 1. - abs(q.g - c.g) / (.04 * c.g + .05)); s += q.r * g; w += g; } gl_FragColor = vec4(s / w, c.g, 0., 1.); }`, u({ t: null, px: V2() }));
    // sunlight caught in the haze: march the shadow map along the view ray
    this.mVol = new THREE.ShaderMaterial({ vertexShader: FSQ, depthTest: false, depthWrite: false, uniforms: { ...this.U, ...u({ tD: null, uR: V4(), uP: V4(), uLim: V2(), uN: 14, uIV: new THREE.Matrix4(), uCam: new THREE.Vector3(), uVolC: new THREE.Vector3(), uVolP: new THREE.Vector2(0.06, 6) }) }, fragmentShader: COMMON + 'varying vec2 vUv; uniform int uN; uniform mat4 uIV; uniform vec3 uCam, uVolC; uniform vec2 uVolP;' + DEPTH + /* glsl */`
      void main() { vec3 rd = mat3(uIV) * vec3((vUv * 2. - 1.) * uP.xy, -1.); float L = length(rd), zm = min(zAt(vUv), 52.), st = zm / float(uN), t = st * ign(gl_FragCoord.xy), s = 0.; for (int i = 0; i < 32; i++) { if (i >= uN) break; vec3 p = uCam + rd * t, q = (uShadowM * vec4(p, 1.)).xyz * .5 + .5; float l = (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1. || q.z > 1.) ? 1. : texture(uShadow, vec3(q.xy, q.z - .001)); s += l * exp(-max(0., p.y - uFogP.z) / uVolP.y); t += st; }
        float mu = dot(rd / L, uSunDir), ph = .10 + .9 * pow(sat(mu * .5 + .5), 5.); gl_FragColor = vec4(uVolC * (1. - exp(-s * st * L * uVolP.x)) * ph, 1.); }` });
    this.mSoft = M(/* glsl */`uniform sampler2D t; uniform vec2 px; void main() { vec3 c = vec3(0.); for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) c += texture2D(t, vUv + (vec2(x, y) - 1.5) * px).rgb; gl_FragColor = vec4(c / 16., 1.); }`, u({ t: null, px: V2() }));
    this.mOut = M(/* glsl */`uniform sampler2D t, b, ao, vol, soft, tD; uniform vec4 rects[4]; uniform vec4 hurt[4]; uniform int n; uniform float bk, time, sat_, con, expo, sharp, aoK, volK; uniform vec3 lift, gain, tintS, tintH; uniform vec2 px; uniform vec4 uDof, uP;
      float lum(vec3 c) { return dot(c, vec3(.26, .62, .12)); }
      vec3 gt(vec3 x) { const float a = 1.02, m = .20, l = .38, c = 1.28; float l0 = (1. - m) * l / a, S0 = m + l0, S1 = m + a * l0, C2 = a / (1. - S1); vec3 w0 = 1. - smoothstep(vec3(0.), vec3(m), x), w2 = step(vec3(S0), x), T = m * pow(max(x, 0.) / m, vec3(c)), S = 1. - (1. - S1) * exp(-C2 * (x - S0)), Li = m + a * (x - m); return T * w0 + Li * (1. - w0 - w2) + S * w2; }
      vec3 sq(vec3 c) { return c / (1. + lum(c)); } vec3 us(vec3 c) { return c / max(1. - lum(c), .04); }
      void main() {
        vec2 q = vec2(.5); vec4 hv = vec4(0.); for (int i = 0; i < 4; i++) { if (i >= n) break; vec4 r = rects[i]; vec2 p = (vUv - r.xy) / r.zw; if (p.x >= 0. && p.y >= 0. && p.x <= 1. && p.y <= 1.) { q = p; hv = hurt[i]; } }
        vec3 c = texture2D(t, vUv).rgb;
        if (sharp > 0.) { vec3 s = sq(c), a1 = sq(texture2D(t, vUv + vec2(px.x, 0.)).rgb), a2 = sq(texture2D(t, vUv - vec2(px.x, 0.)).rgb), a3 = sq(texture2D(t, vUv + vec2(0., px.y)).rgb), a4 = sq(texture2D(t, vUv - vec2(0., px.y)).rgb); vec3 mn = min(s, min(min(a1, a2), min(a3, a4))), mx = max(s, max(max(a1, a2), max(a3, a4))); s += (s - (a1 + a2 + a3 + a4) * .25) * sharp; c = us(clamp(s, mn - (mx - mn) * .12, mx + (mx - mn) * .12)); c = max(c, 0.); }
        if (uDof.z > 0.) { float d = texture2D(tD, vUv).r, z = uP.z * uP.w / (uP.w - d * (uP.w - uP.z)); float co = clamp((abs(z - uDof.x) - uDof.y) / max(uDof.x, 1.) * uDof.z, 0., 1.); c = mix(c, texture2D(soft, vUv).rgb, co); }
        if (aoK > 0.) { float o = mix(1., texture2D(ao, vUv).r, aoK * (1. - .6 * smoothstep(.7, 2.2, lum(c)))); c *= pow(vec3(o), vec3(1.06, 1.12, 1.)); }
        if (volK > 0.) c += texture2D(vol, vUv).rgb * volK;
        c += texture2D(b, vUv).rgb * bk; c *= expo;
        float mc = max(c.r, max(c.g, c.b)) + 1e-4; vec3 pc = gt(c), hp = c / mc * gt(vec3(mc)); c = mix(hp, pc, .62); c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
        float l = lum(c); c = mix(vec3(l), c, sat_); c = mix(c, c * c * (3. - 2. * c), con); c *= mix(tintS, tintH, smoothstep(.05, .85, l)); c = c * gain + lift * (1. - l);
        vec2 d = q - .5; float v = dot(d, d); c *= 1. - v * .50; c = mix(c, hv.rgb, clamp(hv.a * smoothstep(.08, .5, v), 0., 1.));
        c += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 200.; gl_FragColor = vec4(c, 1.);
      }`, u({ t: null, b: null, ao: null, vol: null, soft: null, tD: null, rects: [0, 1, 2, 3].map(V4), hurt: [0, 1, 2, 3].map(() => new THREE.Vector4()), n: 1, bk: 0.3, time: 0, sat_: 1.1, con: 0.25, expo: 1, sharp: 0.5, aoK: 0, volK: 0, lift: new THREE.Vector3(), gain: new THREE.Vector3(1, 1, 1), tintS: new THREE.Vector3(1, 1, 1), tintH: new THREE.Vector3(1, 1, 1), px: V2(), uDof: new THREE.Vector4(), uP: V4() }));
  }
  resize(cssW, cssH, dpr) {
    const w = Math.max(2, Math.round(cssW * dpr)), h = Math.max(2, Math.round(cssH * dpr)), s = this.q.scale, W = Math.max(2, Math.round(w * s)), H = Math.max(2, Math.round(h * s));
    if (w === this.w && h === this.h && W === this.W && H === this.H) return; this.w = w; this.h = h; this.W = W; this.H = H; this.r.setPixelRatio(1); this.r.setSize(w, h, false);
    const T = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, a), Math.max(2, b), { type: this.type, depthBuffer: false, ...o });
    this.main?.depthTexture?.dispose(); this.main?.dispose(); const dt = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); dt.minFilter = dt.magFilter = THREE.NearestFilter; this.main = new THREE.WebGLRenderTarget(W, H, { type: this.type, samples: this.q.msaa, depthBuffer: true, depthTexture: dt, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    for (const t of [...(this.bloomRT || []), this.aoA, this.aoB, this.volA, this.volB, this.softA, this.softB]) t?.dispose(); this.bloomRT = []; let bw = W, bh = H; for (let i = 0; i < 6; i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); this.bloomRT.push(T(bw, bh)); }
    this.aoA = T(W >> 1, H >> 1); this.aoB = T(W >> 1, H >> 1); this.volA = T(W >> 2, H >> 2); this.volB = T(W >> 2, H >> 2); this.softA = T(W >> 1, H >> 1); this.softB = T(W >> 2, H >> 2);
  }
  setQuality(q) { const o = { ...this.q }; Object.assign(this.q, q); this.U.uTaps.value = this.q.taps; this.U.uA2C.value = this.q.msaa ? 1 : 0; if (o.shadow !== this.q.shadow) this._shadowRT(); if (o.msaa !== this.q.msaa || o.scale !== this.q.scale) { const { w, h } = this; this.w = 0; if (w) this.resize(w, h, 1); } }
  // views: [{pos:[x,y,z], look:[x,y,z] | yaw/pitch, fov, rect:[x,y,w,h] in 0..1 from the top left, roll, hurt:[r,g,b,a]}]
  // scenery shadows are drawn once and copied; only moving things are redrawn each frame
  _shadows(r) {
    const gl = r.getContext(), P = r.properties, S = this.staticShadow; if (S && this.staticRT) { try { if (this.staticDirty) { r.setRenderTarget(this.staticRT); r.clear(true, true, false); r.render(S, this.sunCam); this.staticDirty = false; } r.setRenderTarget(this.shadowRT); const a = P.get(this.staticRT).__webglFramebuffer, b = P.get(this.shadowRT).__webglFramebuffer, n = this.q.shadow; r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, a); r.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, b); gl.blitFramebuffer(0, 0, n, n, 0, 0, n, n, gl.DEPTH_BUFFER_BIT, gl.NEAREST); r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null); if (!this.blitOk) { this.blitOk = true; if (gl.getError()) throw new Error('blit'); } r.setRenderTarget(null); r.setRenderTarget(this.shadowRT); r.render(this.shadowScene, this.sunCam); return; } catch { this.staticRT.dispose(); this.staticRT = null; } }
    r.setRenderTarget(this.shadowRT); r.clear(true, true, false); if (S) r.render(S, this.sunCam); r.render(this.shadowScene, this.sunCam);
  }
  render(views, dt, perView) {
    const r = this.r, U = this.U, Q = this.q; this.crowd = [1, 1, 0.74, 0.62, 0.56][views.length] || 0.56; U.uTime.value += dt; r.info.reset();
    this.lightGeo.instanceCount = this.nLights; this.lightBuf.needsUpdate = true; r.setRenderTarget(this.lightRT); r.setClearColor(0, 0); r.clear(true, false, false); if (this.nLights) r.render(this.lightScene, this.lightCam); this.nLights = 0;
    if (Q.shadow) this._shadows(r);
    const W = this.W, H = this.H, out = this.mOut.uniforms, rt = this.main, rects = [], projs = []; rt.viewport.set(0, 0, W, H); rt.scissorTest = false; r.setRenderTarget(rt); r.setClearColor(0, 1); r.clear(true, true, false); out.n.value = views.length;
    views.forEach((v, i) => {
      const c = this.cams[i], [x, y, w, h] = v.rect, X = Math.round(x * W), Y = Math.round((1 - y - h) * H), PW = Math.max(1, Math.round((x + w) * W) - X), PH = Math.max(1, Math.round((1 - y) * H) - Y); c.aspect = PW / PH;
      c.fov = c.aspect < 1.25 ? 2 * Math.atan(Math.tan(v.fov * Math.PI / 360) * Math.min(1.35, 1.25 / c.aspect)) * 180 / Math.PI : v.fov; c.position.set(...v.pos); c.up.set(Math.sin(v.roll || 0), Math.cos(v.roll || 0), 0); c.lookAt(...v.look); c.updateProjectionMatrix(); c.updateMatrixWorld();
      out.rects.value[i].set(x, 1 - y - h, w, h); rects.push([x, 1 - y - h, w, h]); const pe = c.projectionMatrix.elements; projs.push([1 / pe[0], 1 / pe[5], c.near, c.far]); out.hurt.value[i].set(...(v.hurt || [0, 0, 0, 0])); v.f3 = c; perView?.(v, i, c); rt.viewport.set(X, Y, PW, PH); rt.scissor.set(X, Y, PW, PH); rt.scissorTest = true; r.setRenderTarget(rt);
      const ms = rt.samples; if (views.length > 1) rt.samples = 0; r.render(this.scene, c); rt.samples = ms;
    }); rt.scissorTest = false; rt.viewport.set(0, 0, W, H); if (views.length > 1 && rt.samples) { r.setRenderTarget(rt); r.render(this.nothing, quadCam); } // several views share one buffer: resolve it once, whole (a scissored resolve would only keep the last view)
    const D = rt.depthTexture, each = (m, t, f) => views.forEach((v, i) => { const u = m.uniforms, q = rects[i]; u.tD.value = D; u.uR.value.set(...q); u.uP.value.set(...projs[i]); u.uLim.value.set(0.5 / (q[2] * W), 0.5 / (q[3] * H)); f?.(u, this.cams[i]); this.pass(m, t, q); });
    const ao = Q.ssao && this.hdr, vo = Q.vol && this.hdr && Q.shadow && this.mVol.uniforms.uVolP.value.x > 0;
    if (ao) { this.mAO.uniforms.uN.value = Q.ssao; each(this.mAO, this.aoA); const u = this.mBlur.uniforms; u.t.value = this.aoA.texture; u.px.value.set(1 / this.aoA.width, 0); this.pass(this.mBlur, this.aoB); u.t.value = this.aoB.texture; u.px.value.set(0, 1 / this.aoA.height); this.pass(this.mBlur, this.aoA); }
    if (vo) { this.mVol.uniforms.uN.value = Q.vol; each(this.mVol, this.volA, (u, c) => { u.uIV.value.copy(c.matrixWorld); u.uCam.value.copy(c.position); }); const u = this.mSoft.uniforms; u.t.value = this.volA.texture; u.px.value.set(1 / this.volA.width, 1 / this.volA.height); this.pass(this.mSoft, this.volB); }
    if (Q.bloom) {
      let src = rt.texture, sw = W, sh = H; this.bloomRT.forEach((t, i) => { const u = this.mDown.uniforms; u.t.value = src; u.px.value.set(1 / sw, 1 / sh); u.first.value = i === 0 ? 1 : 0; this.pass(this.mDown, t); src = t.texture; sw = t.width; sh = t.height; });
      for (let i = this.bloomRT.length - 1; i > 0; i--) { const s = this.bloomRT[i], u = this.mUp.uniforms; u.t.value = s.texture; u.px.value.set(0.5 / s.width, 0.5 / s.height); u.k.value = 0.82; this.pass(this.mUp, this.bloomRT[i - 1]); }
    }
    if (this.dof) { const u = this.mDown.uniforms, s = this.mSoft.uniforms; u.first.value = 2; u.t.value = rt.texture; u.px.value.set(1 / W, 1 / H); this.pass(this.mDown, this.softA); s.t.value = this.softA.texture; s.px.value.set(1.6 / this.softA.width, 1.6 / this.softA.height); this.pass(this.mSoft, this.softB); out.uDof.value.set(...this.dof, 0); out.uP.value.set(...projs[0]); } else out.uDof.value.set(0, 0, 0, 0);
    out.t.value = rt.texture; out.tD.value = D; out.b.value = this.bloomRT[0].texture; out.ao.value = this.aoA.texture; out.vol.value = this.volB.texture; out.soft.value = this.softB.texture; out.aoK.value = ao ? 1 : 0; out.volK.value = vo ? 1 : 0; out.bk.value = Q.bloom ? 0.30 : 0; out.sharp.value = Q.sharp; out.px.value.set(1 / W, 1 / H); out.time.value = U.uTime.value % 10; this.pass(this.mOut, null);
  }
}
