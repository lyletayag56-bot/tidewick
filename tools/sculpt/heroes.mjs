// Shared props for figures and scenery. The Keepers themselves live in hero_*.mjs.
// Ship's anchor pointing along +z from o
export function anchor(s, o, k, bone, iron = '#5b6a86') {
  const [X, Y, Z] = o, q = (x, y, z) => [X + x * k, Y + y * k, Z + z * k], O = { bone, gl: 0.55, noao: bone !== 'root' }, M = { ...O, mat: 'metal' };
  s.part(iron, M).cap(q(0, 0, -0.18), q(0, 0, 1.12), 0.045 * k, 0.062 * k).tube([q(-0.44, 0, 0.74), q(-0.36, 0, 0.98), q(0, 0, 1.18), q(0.36, 0, 0.98), q(0.44, 0, 0.74)], (t) => (0.04 + 0.035 * Math.sin(t * Math.PI)) * k, 0, { k: 0.05 * k })
    .ext(q(-0.47, 0, 0.72), [[-0.13, -0.11], [0.1, -0.05], [0.02, 0.2]].map((p) => p.map((v) => v * k)), 0.05 * k, 0.012, { rot: [90, 0, 0], k: 0.03 * k }).ext(q(0.47, 0, 0.72), [[0.13, -0.11], [-0.1, -0.05], [-0.02, 0.2]].map((p) => p.map((v) => v * k)), 0.05 * k, 0.012, { rot: [90, 0, 0], k: 0.03 * k });
  s.part('#7a4a2b', { ...O, mat: 'wood', gl: 0.25 }).cap(q(-0.34, 0, 0.16), q(0.34, 0, 0.16), 0.045 * k, 0.045 * k).sph(q(-0.36, 0, 0.16), 0.062 * k).sph(q(0.36, 0, 0.16), 0.062 * k);
  s.part('#d8a84a', { ...M, gl: 0.8 }).tor(q(0, 0, -0.27), 0.085 * k, 0.026 * k, { rot: [0, 0, 90] }).con(q(0, 0, 0.09), q(0, 0, 0.23), 0.075 * k, 0.075 * k, 0.012);
  s.part('#c8b18a', { ...O, mat: 'rope', gl: 0 }).con(q(0, 0, -0.14), q(0, 0, 0.07), 0.058 * k, 0.058 * k, 0.01);
}

export default () => [];
