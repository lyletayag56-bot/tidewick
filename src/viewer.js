// Dev-only contact sheet: renders named models in a grid with the real shaders.
import * as THREE from 'three';
import { inflate, Reader } from './render/assets.js';
import { Batch, Pose } from './render/puppet.js';
import { Engine } from './render/engine.js';
import { COMMON, LIGHTING } from './render/shaders.js'; import { VEIN } from './render/actors.js'; import { ENV } from './render/env.js'; import { skyUniforms, bakeSky } from './render/sky.js';
window.show = async (names, opt = {}) => {
  const rd = new Reader(await inflate(window.ASSETS)), models = {}; for (const m of rd.man.models) if (!names || names.some((n) => m.name === n)) models[m.name] = rd.model(m);
  const list = names.map((n) => models[n]).filter(Boolean), cols = opt.cols || Math.ceil(Math.sqrt(list.length)), rows = Math.ceil(list.length / cols);
  const cv = document.querySelector('canvas'), W = opt.w || 1200, H = opt.h || 800, E = new Engine(cv, { preserve: true, quality: { msaa: 4, scale: 1, tex: 512, sky: [512, 24], vol: 0, ssao: 10, taps: 12 } }); E.resize(W, H, 1);
  const U = E.U; if (opt.sun) U.uSunDir.value.set(...opt.sun); else U.uSunDir.value.set(-0.5, 0.75, 0.62); U.uSunCol.value.set(2.0, 1.62, 1.18); U.uSkyAmb.value.set(0.30, 0.38, 0.58); U.uGndAmb.value.set(0.22, 0.18, 0.19); U.uFogP.value.set(0, 0, 0, 0); U.uNear.value = 0; if (opt.night) { const e = ENV[opt.env || 'quay'], k = opt.night === true ? 1 : opt.night; U.uSunCol.value.set(...e.sunCol.map((v) => v * 1.25)); U.uSkyAmb.value.set(...e.sky.map((v) => v * 1.5)); U.uGndAmb.value.set(...e.gnd.map((v) => v * 1.3)); U.uLightK.value = e.lampK * k; const o = E.mOut.uniforms, [ex, sa, co] = e.grade; o.expo.value = ex; o.sat_.value = sa; o.con.value = co; o.tintS.value.set(...e.tintS); o.tintH.value.set(...e.tintH); } { const e = ENV[opt.env || 'kelp'], s = skyUniforms(e); bakeSky(E, s, e); }
  const cell = opt.cell || Math.max(...list.map((m) => Math.max(m.bb[4] - Math.min(0, m.bb[1]), (m.bb[3] - m.bb[0]), (m.bb[5] - m.bb[2]) * 0.8))) * 1.08; E.setBounds(-60, -60, 60, 60);
  const gnd = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 w; void main() { w = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: COMMON + LIGHTING + 'varying vec3 w; void main() { Surf s = surf(vec3(.10,.105,.14), vec3(0.,1.,0.)); s.rough = .55; gl_FragColor = vec4(lightSurf(s, w, cameraPosition), 1.); }' })); gnd.frustumCulled = false; E.scene.add(gnd);
  const views = [], poses = [];
  list.forEach((m, i) => {
    const b = new Batch(m, U, { cap: 2, outline: opt.outline ?? 0, ds: opt.ds, vein: VEIN[m.name], rim: VEIN[m.name] ? 0.8 : 0.55 }).addTo(E.scene, E.shadowScene), p = new Pose(m); const x = (i % cols) * 30 - 30, z = Math.floor(i / cols) * 30 - 30;
    if (opt.pose) new Function('p', 'm', opt.pose)(p, m); p.solve(x, 0, z, (opt.yaws ? opt.yaws[i % opt.yaws.length] : opt.yaw ?? 25) * Math.PI / 180, 1); b.begin(); b.push(p); b.end(); poses.push([m, p, x, z]);
  });
  // one Engine.render per cell to keep framing simple
  const out = document.createElement('canvas'); out.width = W; out.height = H; const c2 = out.getContext('2d'); const cw = Math.floor(W / cols), ch = Math.floor(H / rows); E.resize(cw, ch, 1);
  for (let i = 0; i < poses.length; i++) {
    const [m, , x, z] = poses[i], y0 = Math.min(0, m.bb[1]), h = (m.bb[4] + y0) / 2, S = opt.S ? opt.S : opt.fit === 'each' ? Math.max(m.bb[4] - y0, m.bb[3] - m.bb[0], (m.bb[5] - m.bb[2]) * 0.9) * 1.12 : cell, D = S * 2.05, el = (opt.el ?? 12) * Math.PI / 180, cy = opt.cy ?? (opt.fit === 'each' ? h : cell * 0.46);
    E.render([{ pos: [x, cy + Math.sin(el) * D, z + Math.cos(el) * D], look: [x, cy, z], fov: 30, rect: [0, 0, 1, 1] }], 0.016); c2.drawImage(cv, (i % cols) * cw, Math.floor(i / cols) * ch); c2.fillStyle = '#fff'; c2.font = '13px sans-serif'; c2.fillText(m.name, (i % cols) * cw + 8, Math.floor(i / cols) * ch + 18);
  }
  document.body.innerHTML = ''; document.body.append(out); return list.map((m) => m.name + ':' + m.I.length / 3);
};
