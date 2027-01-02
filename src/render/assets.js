// Reads the packed asset blob written by tools/pack.mjs.
export async function inflate(b64) {
  const bin = atob(b64), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const ds = new DecompressionStream('gzip');
  return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(ds)).arrayBuffer());
}
export class Reader {
  constructor(u8) { const dv = new DataView(u8.buffer, u8.byteOffset); const n = dv.getUint32(0, true); this.man = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + n))); this.d = u8.subarray(4 + n); }
  ints(e, Out) {
    const { o, n: N, c, b } = e, n = N / c, out = new Out(N), d = this.d; let w = o;
    for (let k = 0; k < c; k++) {
      let prev = 0;
      if (b === 16) { for (let i = 0; i < n; i++) { const z = d[w + i] | d[w + n + i] << 8; prev = (prev + ((z >>> 1) ^ -(z & 1))) & 0xffff; out[i * c + k] = prev; } w += n * 2; }
      else { for (let i = 0; i < n; i++) { const z = d[w + i]; prev = (prev + ((z >>> 1) ^ -(z & 1))) & 0xff; out[i * c + k] = prev; } w += n; }
    }
    return out;
  }
  tris(e, big) { // the other half of Packer.tris
    if (!e) return null; const c = this.d.subarray(e.o, e.o + e.m), x = this.d.subarray(e.x, e.x + e.y), out = big ? new Uint32Array(e.n) : new Uint16Array(e.n), E = new Int32Array(32), V = new Int32Array(16); let eh = 0, vh = 0, next = 0, last = 0, ci = 0, xi = 0;
    const edge = (a, b) => { E[eh * 2] = a; E[eh * 2 + 1] = b; eh = eh + 1 & 15; }, vert = (k) => { let v; if (k === 0) v = last = next++; else if (k < 15) return V[vh - k & 15]; else { let u = 0, s = 0, b; do { b = x[xi++]; u |= (b & 127) << s; s += 7; } while (b > 127); v = last += u >>> 1 ^ -(u & 1); } V[vh] = v; vh = vh + 1 & 15; return v; };
    for (let t = 0; t < e.n; t += 3) { const q = c[ci++], h = q >> 4; let a, b, d; if (h < 15) { const k = eh - 1 - h & 15; a = E[k * 2]; b = E[k * 2 + 1]; d = vert(q & 15); } else { const r = c[ci++]; a = vert(q & 15); b = vert(r >> 4); d = vert(r & 15); edge(b, a); } edge(d, b); edge(a, d); out[t] = a; out[t + 1] = b; out[t + 2] = d; }
    return out;
  }
  model(m) {
    const nv = m.nv, f = m.f, p = this.ints(m.P, Uint16Array), w = m.W && this.ints(m.W, Int16Array), n = this.ints(m.N, Uint8Array), g = m.G && this.ints(m.G, Uint8Array), C = this.ints(m.C, Uint8Array), P = new Int16Array(nv * 4), N = new Int8Array(nv * 4), k = f ? 1 : 65534 / 4095;
    for (let i = 0; i < nv; i++) {
      const o = i * 4; P[o] = Math.round(p[i * 3] * k - 32767); P[o + 1] = Math.round(p[i * 3 + 1] * k - 32767); P[o + 2] = Math.round(p[i * 3 + 2] * k - 32767); if (w) P[o + 3] = w[i];
      let x = n[i * 2] / 127.5 - 1, y = n[i * 2 + 1] / 127.5 - 1; const z = 1 - Math.abs(x) - Math.abs(y), t = Math.max(-z, 0); x += x >= 0 ? -t : t; y += y >= 0 ? -t : t; const l = 127 / Math.hypot(x, y, z); N[o] = Math.round(x * l); N[o + 1] = Math.round(y * l); N[o + 2] = Math.round(z * l); if (g) N[o + 3] = g[i];
      if (!f) { C[o] = C[o] << 1 | C[o] >> 6; C[o + 1] = C[o + 1] << 1 | C[o + 1] >> 6; C[o + 2] = C[o + 2] << 1 | C[o + 2] >> 6; C[o + 3] = C[o + 3] << 2 | C[o + 3] >> 4; }
    }
    return { name: m.name, nv, c: m.c, s: m.s, bb: m.bb, x: m.x, pts: m.pts, dye: m.dye, bones: m.bones.map((b) => ({ name: b[0], parent: b[1], pos: [b[2], b[3], b[4]] })),
      P, N, C, B: this.ints(m.B, Uint8Array), E: m.E ? this.ints(m.E, Uint8Array) : null, D: m.D ? this.ints(m.D, Uint8Array) : null, sz: m.sz || 1, I: this.tris(m.I, nv > 65535), L: this.tris(m.L, nv > 65535) };
  }
}
