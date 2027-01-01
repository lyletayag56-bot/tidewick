// Cobbler's Quay: a dusk harbour. The drained basin is a third lane at low tide.
import { Land, box, circle, path, union, minus, wob, ramp, smooth, lerp, clamp, noise3, hex, mixc, rng, trace } from './lib.mjs';
const TOWN = 1.6, PLAZA = 3.1, FLOOR = -0.75;
const land = new Land({ x0: -62, z0: -52, x1: 62, z1: 62, cliff: 0.55, base: (x, z) => lerp(-1.0, -4.2, smooth(22, 52, z)) + noise3(x * 0.12, 1, z * 0.12) * 0.35 });
const basin = box(0, 27, 19.5, 26.5, 0, 3);
const town = minus(wob(union(box(0, -20, 50, 24, 0, 6), box(-35, 10, 13.5, 24, 0, 5), box(35, 8, 13.5, 21, 0, 5)), 0.7, 0.1, 3), basin);
land.set(wob(circle(0, 24, 26), 2, 0.1, 8), (x, z) => FLOOR - smooth(20, 40, z) * 0.75 + noise3(x * 0.2, 4, z * 0.2) * 0.14, 9)
  .set(town, TOWN, 0.55)
  .set(path([[0, 13.5], [0, 2]], 5.2), ramp(0, 13.8, FLOOR + 0.05, 0, 1.2, TOWN), 0.9)                        // slipway
  .set(path([[-35, 36], [-35, 26]], 5), ramp(-35, 40, -1.9, -35, 25, TOWN), 1.3)                              // west boat ramp
  .set(box(0, -15, 12.5, 9.5, 0, 3), PLAZA, 0.5)
  .set(path([[0, -7.5], [0, -3.4]], 3.8), ramp(0, -7.6, PLAZA, 0, -2.8, TOWN), 0.4)
  .set(path([[-11, -15], [-17.5, -15]], 3.4), ramp(-11.5, -15, PLAZA, -17.5, -15, TOWN), 0.4)
  .set(path([[11, -15], [17.5, -15]], 3.4), ramp(11.5, -15, PLAZA, 17.5, -15, TOWN), 0.4)
  .set(wob(box(-24, -41, 60, 9, 0, 3), 1.8, 0.12, 5), (x, z) => 7 + noise3(x * 0.1, 2, z * 0.1) * 1.6, 1.5)   // cliffs behind the town
  .set(wob(box(40, -43, 34, 9, 0, 3), 1.8, 0.12, 6), (x, z) => 8.5 + noise3(x * 0.1, 7, z * 0.1) * 1.6, 1.5)
  .set(wob(box(-58, -20, 7, 34, 0, 3), 1.6, 0.12, 7), (x, z) => 6 + noise3(x * 0.1, 3, z * 0.1) * 1.5, 1.4)
  .set(wob(box(59, -34, 6, 9, 0, 3), 1.4, 0.12, 9), 7, 1.3).set(wob(box(59, 6, 6, 21, 0, 3), 1.4, 0.12, 9), (x, z) => 5.5 + noise3(x * 0.1, 5, z * 0.1), 1.3)
  .set(path([[48, -18], [62, -18]], 4.6), TOWN, 1.2);
const paint = (x, y, z, ny, s) => {
  const inTown = town(x, z), cliff = smooth(1.0, 1.9, s), up = y > 4.6 ? 1 : 0; let w = [0, 0, 0, 0], col;
  const sand = mixc(hex('#e6bd8c'), hex('#b98a78'), smooth(-0.4, -2.4, y)), pave = mixc(hex('#b6ac9b'), hex('#949297'), noise3(x * 0.15, 0, z * 0.15) * 0.5 + 0.5), grass = mixc(hex('#7ea75c'), hex('#5b9468'), noise3(x * 0.09, 3, z * 0.09) * 0.5 + 0.5), rock = mixc(hex('#94897e'), hex('#6d6872'), noise3(x * 0.2, y * 0.4, z * 0.2) * 0.5 + 0.5);
  const verge = smooth(0.1, 0.45, noise3(x * 0.11, 12, z * 0.11) + (Math.abs(x) > 40 || z < -26 ? 0.35 : -0.25)) * (inTown < -1.2 ? 1 : 0) * (y < 2.4 ? 1 : 0);
  if (cliff > 0.02 && y > TOWN + 0.25 && !(Math.abs(x) < 14 && z > -26)) { w[2] = cliff; col = rock; } else if (cliff > 0.02) { w[3] = cliff * 0.9; w[2] = cliff * 0.2; col = mixc(hex('#a39a90'), hex('#737079'), smooth(1.4, -1, y)); }
  const f = 1 - cliff; if (up) { w[0] += f; } else if (inTown < 0.3 && y > 1.2) { w[3] += f * (1 - verge); w[0] += f * verge; } else if (y > -0.6 && Math.abs(x) < 5.6 && z < 13) w[3] += f; else w[1] += f;
  const flat = w[1] > w[0] && w[1] > w[3] ? sand : mixc(pave, grass, up ? 1 : verge); col = col ? mixc(flat, col, cliff) : flat; return { col, w };
};
const R = rng(11), P = []; const add = (m, x, z, yaw = 0, s = 1, o = {}) => P.push({ m, x: +x.toFixed(2), z: +z.toFixed(2), yaw: +(yaw * Math.PI / 180).toFixed(3), s: +s.toFixed(3), ...o });
const TINT = ['#f6cdb0', '#f3a99a', '#f4e3bd', '#9fd0cb', '#c7b8e2', '#ffd58c'], house = (m, x, z, yaw, i, s = 1) => add(m, x, z, yaw, s, { t: TINT[i % 6], r: 2.6, box: m === 'houseB' ? [2.8, 2.4] : [2.1, 2.3], hgt: 8 });
[['houseA', -30, -29.5, 4], ['houseB', -23, -30, -3], ['houseC', -16.6, -30.4, 2], ['houseB', -9.6, -30.6, 0], ['houseA', -2.6, -30.8, 3], ['houseC', 3.4, -30.6, -4], ['houseA', 9, -30.8, 2], ['houseB', 16, -31, -2], ['houseC', 22.8, -30.8, 3], ['houseA', 29, -31, -3], ['houseB', 36.5, -31, 1]].forEach(([m, x, z, y], i) => house(m, x, z, y, i));
[['houseC', -46.5, 1, 88], ['houseA', -46.8, 8, 92], ['houseB', -47, 16, 90], ['houseA', 46.2, 2, -90], ['houseC', 46.6, 9, -88], ['houseB', 46.4, 17, -92], ['houseA', -45, -10, 70]].forEach(([m, x, z, y], i) => house(m, x, z, y, i + 2));
add('arch', 50, -18, 90, 1, { r: 0, col: [[2.35, 0, 1.1], [-2.35, 0, 1.1]] }); add('crane', -22.6, 15, 90, 1, { r: 1.6, c: 1.4 }); add('crane', 23, 20, -100, 1, { r: 1.6, c: 1.4 }); add('bigAnchor', -7.8, -20.5, 20, 0.8, { r: 1.4, c: 1.1 });
for (const [x, z, yw] of [[-13.5, -4.5, 0], [13.5, -4.5, 180], [-13, -24.5, 0], [13, -24.5, 180], [-23.5, 3, 180], [23.5, 3, 0], [-23.5, 25, 180], [23.5, 13, 0], [-40, -16, 0], [36, -24, 180], [-28, -24.5, 90], [24, -24.5, 90], [-43.5, 22, 0], [42.5, 22, 180]]) add('lamppost', x, z, yw, 1, { r: 0.5, c: 0.3, glow: 1 });
for (const [x, z] of [[-19.9, 6], [-19.9, 12], [-19.9, 21], [-19.9, 28], [20, 6], [20, 12], [20, 25], [20, 18], [-8, 0.4], [8, 0.4]]) add('bollard', x, z, R() * 360, 1, { r: 0.4, c: 0.35 });
[[-25, 8.4, 3], [-26.2, 9.2, 0], [27, 9, 1], [28, 10.2, 2], [-41, 27, 2], [40, -10, 1], [39, -11.4, 0], [-18, -22, 3], [19.5, -21, 0], [30.6, 24, 2], [-29.5, 30.5, 0]].forEach(([x, z, k]) => add(['crate', 'barrel', 'pots', 'crate'][k], x, z, R() * 360, 0.95 + R() * 0.25, { r: 0.7, c: k === 2 ? 0.9 : 0.62 }));
add('nets', -40, 12, 90, 1, { r: 1, box: [1.6, 0.3] }); add('nets', 40, 25, 0, 1, { r: 1, box: [1.6, 0.3] }); add('pots', -41, 7, 20, 1, { r: 0.8, c: 0.9 }); add('pots', 29.6, 1.6, 100, 1, { r: 0.8, c: 0.9 });
[[-14, 17, 30, 0], [12, 22, 200, 1], [-8, 33, 110, 2], [13, 34, 300, 3]].forEach(([x, z, y, i]) => add('boat', x, z, y, 1.15, { t: ['#ff8a72', '#8fd3cc', '#ffe3a0', '#b5a6e6'][i], float: 1 })); add('sailboat', -15, 47, 160, 1.1, { t: '#ffb29a', float: 1.0 }); add('sailboat', 27, 45, 215, 1.15, { t: '#a6dcd6', float: 1.0 });
for (const z of [15, 19]) add('pier', -18.2 + (z - 15) * 0, z, 90, 1, { y: TOWN, skip: 1 }); P.splice(P.length - 2, 2);
const decks = []; const deck = (x, z, yaw, n) => { const c = Math.cos(yaw * Math.PI / 180), s = Math.sin(yaw * Math.PI / 180); for (let i = 0; i < n; i++) add('pier', x + s * 4 * i, z + c * 4 * i, yaw, 1, { y: TOWN }); decks.push([+(x + s * 2 * (n - 1)).toFixed(2), +(z + c * 2 * (n - 1)).toFixed(2), 1.5, 2 * n, +(yaw * Math.PI / 180).toFixed(3), TOWN, TOWN]); };
deck(-17.9, 24.5, 90, 2); deck(18, 15.5, -90, 2); deck(30, 31, 0, 3);
for (let i = 0; i < 26; i++) { const x = -54 + R() * 108, z = -37 - R() * 10; add(R() < 0.6 ? 'pine' : 'bush', x, z, R() * 360, 0.75 + R() * 0.6, { r: 0.8 }); }
for (const [x, z] of [[-55, -8], [-56, 4], [-55, 12], [56, 2], [57, 12], [55, 22], [56, -32]]) add('pine', x, z, R() * 360, 0.8 + R() * 0.4, { r: 0.8 });
for (const [x, z, s] of [[-19, -10, 0.9], [18.6, -9, 0.8], [-37, -24, 1.1], [31.5, -25, 1], [-29, -3, 0.8], [42, -4, 0.9], [42.8, -13, 1.1], [-14.8, -20.4, 0.7]]) add('bush', x, z, R() * 360, s, { r: 0.7, c: 0.6 * s });
for (const [x, z, s, k] of [[-24, 46, 1.1, 0], [40, 40, 1.4, 2], [21, 38, 0.8, 1], [-22, 37, 0.7, 1], [6, 47, 0.7, 0], [-48, 34, 1.5, 2], [49, 31, 1.3, 2], [-49.5, 26, 1.1, 0], [-9, 24, 0.4, 1], [8, 29, 0.45, 0]]) add(['rockA', 'rockB', 'rockC'][k], x, z, R() * 360, s, { r: 1.3 * s, c: 1.15 * s });
// street life: stalls, planters, orchard trees, lights and bunting strung between posts
for (const [x, z, y] of [[-31.5, -21.5, 160], [28.5, -21.8, 200], [-42.2, -4.5, 78], [41.5, 13, -96]]) add('stall', x, z, y, 1, { r: 1.7, box: [1.45, 0.8], hgt: 2.6 });
for (const [x, z] of [[-26.4, -26.6], [-13.2, -27.2], [-6, -27.4], [6.1, -27.5], [12.6, -27.4], [19.3, -27.3], [32.8, -27.5], [-43.4, 4.6], [-43.6, 12], [43, 5.6], [43.2, 13.2], [-15.2, -6.0], [15.2, -6.2]]) add('planter', x, z, R() * 360, 0.9 + R() * 0.2, { r: 0.6, c: 0.42 });
for (const [x, z, s] of [[-21.5, -27.2, 0.8], [25.6, -27.6, 0.85], [-38, 20.5, 0.9], [37.2, -4.8, 0.95], [38.6, 20, 0.85], [-43, -14.6, 0.95]]) add('orchard', x, z, R() * 360, s, { r: 0.8, c: 0.4 });
for (const [x, z, y, s] of [[-28.2, -25.2, 8, 1], [-6.2, -26.0, -4, 1], [2.9, -26.1, 3, 1], [12.4, -26.2, -5, 1], [31, -26.4, 6, 1]]) add('buntingA', x, z, y, s, { y: TOWN + 4.7 }); for (const [x, z, y] of [[-17.2, -25.8, 2], [21.6, -26, 4], [-43.6, 9, 88], [43.6, 9.6, 92], [0, -24.7, 0]]) add('lights', x, z, y, 1.05, { y: TOWN + 4.4 + (z === -24.7 ? 1.2 : 0) });
for (let i = 0; i < 24; i++) { const x = -50 + R() * 100, z = -38 - R() * 9; add('fern', x, z, R() * 360, 0.8 + R() * 0.8, {}); }
const plaza = box(0, -15, 12.5, 9.5, 0, 3); for (const [sd, h] of [[town, TOWN], [plaza, PLAZA]]) trace(sd, land, 1.62, (x, z, yaw) => add('kerb', x, z, yaw, 1, { y: h - 0.2 }), { ok: (x, z) => Math.abs(x) < 49 && z > -26 && z < 34 });
add('lighthouse', 78, 74, 0, 1.25, { y: 4, far: 1 }); add('seastack', 74, 78, 40, 1, { y: -5, far: 1 }); add('seastack', -92, 64, 160, 1.5, { y: -6, far: 1 }); add('seastack', -40, 128, 220, 1.8, { y: -6, far: 1 }); add('seastack', 118, 28, 300, 1.4, { y: -6, far: 1 }); add('sailboat', 34, 98, 60, 1.4, { t: '#ffd9a0', far: 1, float: 1 });
export default { id: 'quay', name: "Cobbler's Quay", land, paint, wall: (x, z) => (Math.abs(x) < 24 && z > -28 && z < 33) || (Math.abs(x) < 50 && z > -26 && z < 34 && town(x, z) < 1.5 && !(Math.abs(x) > 47)) ? 1 : 0, props: P, decks,
  tide: { low: -1.5, mid: -0.25, high: 0.95 }, lamp: [0, -15], start: [[-2.5, -8], [2.5, -8], [-5, -9], [5, -9]], bounds: [-52, -29, 52, 44],
  lanes: [
    { id: 'west', name: 'West ramp', pts: [[-35, 46], [-35, 38], [-35, 26], [-33, 12], [-33, -2], [-28, -12], [-19, -15], [-11, -15], [-3, -15]], w: 3.4 },
    { id: 'east', name: 'Tide gate', pts: [[60, -18], [50, -18], [38, -16], [31, -5], [25, -8], [18.5, -15], [11, -15], [3, -15]], w: 3 },
    { id: 'basin', name: 'Drained basin', pts: [[4, 56], [3, 44], [-3, 33], [4, 23], [0, 14], [0, 2], [0, -3], [0, -8], [0, -12]], w: 4, when: { low: 1, mid: 0.7, high: 0 } },
    { id: 'harbour', name: 'Harbour mouth', pts: [[-4, 58], [2, 40], [-2, 26], [0, 12], [0, 3], [0, -3], [0, -8], [0, -12]], w: 4, when: { low: 0, mid: 0, high: 1 }, swim: 1, land: 3 }],
  fly: [[-20, 58], [22, 56]], glow: '#ffc873' };
