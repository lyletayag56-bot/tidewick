// What the Keepers can wear. For show only: nothing in here changes a fight.
// A look's key is also the name of its model: 'brigg' is the Keeper's own kit, 'brigg_deep' the Deepborn outfit, 'brigg_deep#kelp' the same one dyed.
// glow is the light it gives off (linear, brighter than 1): the Keeper's lamp-light, weapon trail, casting circles and idle sparks all take it.
export const SETS = {
  shore: { name: 'Shore Leave', cost: 400, col: '#ff9f5a', desc: 'The crew on its day off. Sun cream is not armour, and nobody cares.' },
  rime: { name: 'Rimeguard', cost: 1200, col: '#8fdcff', desc: 'Fur, steel and old ice, for the watch that never comes in from the cold.' },
  deep: { name: 'Deepborn', cost: 3000, col: '#c86bff', desc: 'What the Keepers might have been, had the deep kept them.' } };
const L = (name, desc, glow, alt) => ({ name, desc, glow, alt }); // alt: the second colour in its skills
export const LOOKS = {
  brigg_shore: L('Bosun Ashore', 'An inflatable anchor, a puffin for a belt, and orders to relax.', [2.6, 0.75, 1.3], [2.6, 2.0, 0.5]),
  tansy_shore: L('Campfire', 'Star-shaped shades and the biggest toasted marshmallow on the coast.', [2.6, 1.25, 0.45], [2.6, 0.5, 1.2]),
  fathom_shore: L('Goldfish Bowl', 'Gravel, a plastic castle, and an eel with a snorkel. Nobody asks.', [0.5, 2.0, 2.3], [2.4, 0.55, 0.9]),
  pip_shore: L('Parasol Pip', 'A windmill off the pier and a parasol that flies better than it shades.', [2.5, 1.5, 0.35], [0.4, 1.7, 2.5]),
  sable_shore: L('Long Shade', 'A hat with its own weather and a water gun nobody laughs at twice.', [2.4, 0.65, 1.9], [0.5, 2.2, 2.3]),
  morrow_shore: L('Shrimping Nan', 'Out at low tide with a net, a flask, and a jellyfish she calls Gerald.', [0.55, 2.2, 1.3], [2.4, 1.5, 0.5]),
  gasket_shore: L('Grillmaster', 'Hot coals, oven gloves, and a gull with strong views on sausages.', [2.7, 0.8, 0.2], [2.6, 1.7, 0.6]),
  isla_shore: L('Fruit Punch', 'Ninety-five percent water melon. The other five is temper.', [2.5, 0.6, 0.8], [1.2, 2.4, 0.4]),
  brigg_rime: L('Icebreaker', 'Walks through pack ice. Does not walk around it.', [0.45, 1.5, 2.6], [1.5, 2.0, 2.5]),
  tansy_rime: L('Cold Flame', 'A fire that burns blue and leaves frost where it falls.', [0.5, 1.45, 2.6], [1.5, 0.8, 2.7]),
  fathom_rime: L('Narwhal', 'The horn is for the ice. The eel is for company.', [0.4, 1.9, 2.3], [1.5, 2.1, 2.4]),
  pip_rime: L('First Flake', 'No two are alike, and this one answers back.', [0.9, 1.8, 2.5], [0.5, 2.4, 1.7]),
  sable_rime: L('Snow Owl', 'You will not hear the shot. You would not hear the owl either.', [1.3, 1.5, 2.6], [2.5, 1.8, 0.7]),
  morrow_rime: L('Aurora', 'She wears the northern lights, and they behave.', [0.5, 2.4, 1.6], [1.5, 0.8, 2.7]),
  gasket_rime: L('Snowplough', 'Clears the quay by six in the morning, whoever is on it.', [0.45, 1.6, 2.6], [1.6, 2.1, 2.5]),
  isla_rime: L('Winterbloom', 'The flowers that open when everything else has shut.', [0.8, 2.0, 2.3], [2.5, 0.5, 0.7]),
  brigg_deep: L('Anglerjaw', 'The hat has teeth. The hat is hungry.', [0.3, 2.2, 2.6], [2.6, 1.5, 0.35]),
  tansy_deep: L('Stingbright', 'Soft, lovely, and the last thing small fish see.', [2.6, 0.5, 1.5], [2.6, 1.4, 0.3]),
  fathom_deep: L('Shellback', 'Something moved into the suit. The eel has made its peace.', [1.5, 2.4, 0.4], [0.3, 2.2, 2.6]),
  pip_deep: L('Venomfin', 'Every spine carries poison. Hugs are by appointment.', [2.6, 0.35, 1.9], [0.3, 2.2, 2.6]),
  sable_deep: L('Nightray', 'A shadow with wings that passes over, and then you are found.', [0.95, 0.7, 2.8], [0.3, 2.2, 2.6]),
  morrow_deep: L('Mother of Arms', 'Eight more hands for the knitting.', [2.3, 0.45, 2.4], [1.2, 0.6, 2.8]),
  gasket_deep: L('Old Pincers', 'Three hundred years of crab on a boiler that never went out.', [0.35, 2.4, 1.9], [1.6, 2.5, 0.4]),
  isla_deep: L('Moonjelly', 'She drifts. Her garden drifts with her. Do not touch either.', [1.5, 0.9, 2.8], [2.6, 0.9, 1.9]) };
for (const k in LOOKS) [LOOKS[k].h, LOOKS[k].set] = k.split('_');
// Dyes recolour any outfit: a main cloth, b second cloth, c trim, g glow. What is skin, hair, wood or bone stays as it is.
export const DYES = {
  coral: { name: 'Coral', cost: 250, a: '#e8503f', b: '#ffe3c4', c: '#f0b04a', g: '#ff8a5c', glow: [2.6, 0.9, 0.4] },
  kelp: { name: 'Kelp', cost: 250, a: '#1f7a55', b: '#d9c98a', c: '#c98f3f', g: '#9dff6a', glow: [1.1, 2.4, 0.45] },
  ink: { name: 'Ink', cost: 500, a: '#2b2340', b: '#7a3fd0', c: '#b9c6ea', g: '#b06cff', glow: [1.5, 0.6, 2.8] },
  gull: { name: 'Gull', cost: 500, a: '#eef3fb', b: '#7f93b5', c: '#f2b134', g: '#7fe6ff', glow: [0.5, 1.9, 2.5] },
  gold: { name: 'Sunken Gold', cost: 2500, a: '#e0a12e', b: '#12404a', c: '#ffe08a', g: '#ffd24a', glow: [2.7, 1.8, 0.4] } };
export const lookKey = (id, set, dye) => id + (set ? '_' + set : '') + (dye ? '#' + dye : '');
export const looksOf = (id) => [id, ...Object.keys(SETS).map((s) => id + '_' + s)];
