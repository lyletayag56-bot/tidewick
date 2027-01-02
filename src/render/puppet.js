// Instanced, GPU-skinned model batches. One draw call per model (plus one outline and one shadow call).
import * as THREE from 'three';
import { COMMON, LIGHTING, PUPPET_VS, PUPPET_FS, DEPTH_FS } from './shaders.js';

export class Pose {
  constructor(model) {
    const b = model.bones; this.model = model; this.n = b.length; this.idx = {}; b.forEach((x, i) => { this.idx[x.name] = i; });
    this.par = b.map((x) => x.parent); this.rest = b.map((x) => x.pos); this.loc = new Float32Array(this.n * 9);
    this.m = new Float32Array(this.n * 12); this.tint = [1, 1, 1, 0]; this.fx = [0, 0, 0, 0]; this.reset();
  }
  reset() { const l = this.loc; l.fill(0); for (let i = 0; i < this.n; i++) l[i * 9 + 6] = l[i * 9 + 7] = l[i * 9 + 8] = 1; return this; }
  // rotate (radians, adds), move and scale a bone by name; unknown names are ignored so rigs can share animation code
  r(name, x, y = 0, z = 0) { const i = this.idx[name]; if (i === undefined) return this; const l = this.loc, o = i * 9; l[o] += x; l[o + 1] += y; l[o + 2] += z; return this; }
  t(name, x, y = 0, z = 0) { const i = this.idx[name]; if (i === undefined) return this; const l = this.loc, o = i * 9 + 3; l[o] += x; l[o + 1] += y; l[o + 2] += z; return this; }
  s(name, x, y = x, z = x) { const i = this.idx[name]; if (i === undefined) return this; const l = this.loc, o = i * 9 + 6; l[o] *= x; l[o + 1] *= y; l[o + 2] *= z; return this; }
  // place in the world and compute bone matrices (3x4 row-major). ex/ez tilt the whole model.
  solve(px, py, pz, yaw = 0, sc = 1, tiltX = 0, tiltZ = 0, sq = 1) {
    const { loc: l, m, par, rest } = this;
    for (let i = 0; i < this.n; i++) {
      const o = i * 9; let x = l[o], y = l[o + 1], z = l[o + 2], tx = l[o + 3], ty = l[o + 4], tz = l[o + 5], sx = l[o + 6], sy = l[o + 7], sz = l[o + 8];
      const p = par[i];
      if (p < 0) { x += tiltX; y += yaw; z += tiltZ; const wide = 1 / Math.sqrt(sq); sx *= sc * wide; sy *= sc * sq; sz *= sc * wide; tx += px; ty += py; tz += pz; } else { tx += rest[i][0] - rest[p][0]; ty += rest[i][1] - rest[p][1]; tz += rest[i][2] - rest[p][2]; }
      const cx = Math.cos(x), nx = Math.sin(x), cy = Math.cos(y), ny = Math.sin(y), cz = Math.cos(z), nz = Math.sin(z);
      // R = Ry * Rx * Rz
      const a = (cy * cz + ny * nx * nz) * sx, b = (-cy * nz + ny * nx * cz) * sy, c = ny * cx * sz, d = cx * nz * sx, e = cx * cz * sy, f = -nx * sz, g = (-ny * cz + cy * nx * nz) * sx, h = (ny * nz + cy * nx * cz) * sy, k = cy * cx * sz;
      const q = i * 12;
      if (p < 0) { m[q] = a; m[q + 1] = b; m[q + 2] = c; m[q + 3] = tx; m[q + 4] = d; m[q + 5] = e; m[q + 6] = f; m[q + 7] = ty; m[q + 8] = g; m[q + 9] = h; m[q + 10] = k; m[q + 11] = tz; } else {
        const w = p * 12;
        for (let r = 0; r < 3; r++) { const A = m[w + r * 4], B = m[w + r * 4 + 1], C = m[w + r * 4 + 2], D = m[w + r * 4 + 3]; m[q + r * 4] = A * a + B * d + C * g; m[q + r * 4 + 1] = A * b + B * e + C * h; m[q + r * 4 + 2] = A * c + B * f + C * k; m[q + r * 4 + 3] = A * tx + B * ty + C * tz + D; }
      }
    }
    return this;
  }
  // world position of a rest-space point on a bone
  at(bone, x, y, z, out = [0, 0, 0]) { const i = typeof bone === 'number' ? bone : this.idx[bone] ?? 0, q = i * 12, m = this.m, R = this.rest[i]; x -= R[0]; y -= R[1]; z -= R[2]; for (let r = 0; r < 3; r++) out[r] = m[q + r * 4] * x + m[q + r * 4 + 1] * y + m[q + r * 4 + 2] * z + m[q + r * 4 + 3]; return out; }
  pt(name, out) { const p = this.model.pts[name]; return p ? this.at(p[0], p[1], p[2], p[3], out) : this.at(0, 0, 1, 0, out); }
}

function geo(model, idx) {
  const g = new THREE.InstancedBufferGeometry();
  const A = model.attrs || (model.attrs = { aPos: new THREE.BufferAttribute(model.P, 4, true), aNor: new THREE.BufferAttribute(model.N, 4, true), aCol: new THREE.BufferAttribute(model.C, 4, true), aBone: new THREE.BufferAttribute(model.B, 4, false), aExt: new THREE.BufferAttribute(model.E, 4, false) });
  for (const k in A) g.setAttribute(k, A[k]); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.instanceCount = 0; return g;
}

export class Batch {
  // opts: cap, outline, cel, rim, sway, detail, lod, shadow
  constructor(model, U, opts = {}) {
    this.model = model; this.o = { cap: 32, outline: 0, rim: 0.55, sway: false, shadow: true, order: 0, ...opts }; this.w = model.bones.length * 3 + 2; this.count = 0;
    this._alloc(this.o.cap);
    const uni = { ...U, uCenter: { value: new THREE.Vector3(...model.c) }, uScale: { value: model.s }, uPose: { value: this.tex }, uBones: { value: model.bones.length }, uOutline: { value: this.o.outline }, uRim: { value: this.o.rim }, ...(this.o.vein ? { uVein: { value: new THREE.Vector3(...this.o.vein) } } : {}), uDs: { value: this.o.ds ?? Math.max(0.16, Math.min(1.25, 1.7 / model.sz)) } };
    this.uni = uni; const def = {}; if (model.coat) { const k = model.coat; def.COAT = k.kind; uni.uCoatB = { value: new THREE.Vector3(...k.b) }; uni.uCoatG = { value: new THREE.Vector3(...k.g).multiplyScalar(0.8) }; uni.uCoatK = { value: new THREE.Vector2(k.a, k.flat) }; } if (this.o.vein) def.MURK = 1; if (this.o.sway) def.SWAY = 1; if (model.x?.leaf) def.LEAF = 1;
    const vs = COMMON + PUPPET_VS;
    this.mat = new THREE.ShaderMaterial({ uniforms: uni, defines: def, vertexShader: vs, fragmentShader: COMMON + LIGHTING + PUPPET_FS, side: model.x?.two ? THREE.DoubleSide : THREE.FrontSide, alphaToCoverage: !!model.x?.leaf });
    this.g = geo(model, this.o.lod && model.L ? model.L : model.I); this.mesh = new THREE.Mesh(this.g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = this.o.order; this.objs = [this.mesh];
    if (this.o.outline) { this.omat = new THREE.ShaderMaterial({ uniforms: uni, defines: { ...def, OUTLINE: 1 }, vertexShader: vs, fragmentShader: COMMON + LIGHTING + PUPPET_FS, side: THREE.BackSide }); this.omesh = new THREE.Mesh(this.g, this.omat); this.omesh.frustumCulled = false; this.objs.push(this.omesh); }
    if (this.o.shadow) { this.sg = geo(model, model.L || model.I); this.smat = new THREE.ShaderMaterial({ uniforms: uni, defines: def, vertexShader: vs, fragmentShader: COMMON + DEPTH_FS, side: THREE.DoubleSide, colorWrite: false }); this.smesh = new THREE.Mesh(this.sg, this.smat); this.smesh.frustumCulled = false; }
  }
  _alloc(cap) { const old = this.data; this.cap = cap; this.data = new Float32Array(this.w * cap * 4); if (old) this.data.set(old); this.tex?.dispose(); this.tex = new THREE.DataTexture(this.data, this.w, cap, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true; if (this.uni) this.uni.uPose.value = this.tex; }
  begin() { this.count = 0; }
  push(pose) {
    if (this.count >= this.cap) this._alloc(this.cap * 2);
    const { m, rest, n } = pose, d = this.data; let o = this.count++ * this.w * 4;
    for (let i = 0; i < n; i++) { const q = i * 12, R = rest[i]; for (let r = 0; r < 12; r += 4) { const a = m[q + r], b = m[q + r + 1], c = m[q + r + 2]; d[o++] = a; d[o++] = b; d[o++] = c; d[o++] = m[q + r + 3] - a * R[0] - b * R[1] - c * R[2]; } }
    const t = pose.tint, f = pose.fx; d[o++] = t[0]; d[o++] = t[1]; d[o++] = t[2]; d[o++] = t[3]; d[o++] = f[0]; d[o++] = f[1]; d[o++] = f[2]; d[o] = f[3];
  }
  end() { this.g.instanceCount = this.count; if (this.sg) this.sg.instanceCount = this.count; const v = this.count > 0; for (const m of this.objs) m.visible = v; if (this.smesh) this.smesh.visible = v; if (v) this.tex.needsUpdate = true; }
  addTo(scene, shadowScene) { scene.add(...this.objs); if (this.smesh && shadowScene) shadowScene.add(this.smesh); return this; }
  dispose() { this.g.dispose(); this.sg?.dispose(); this.mat.dispose(); this.omat?.dispose(); this.smat?.dispose(); this.tex.dispose(); for (const m of this.objs) m.removeFromParent(); this.smesh?.removeFromParent(); }
}
