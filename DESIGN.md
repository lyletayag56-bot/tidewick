# TIDEWICK: design notes (original game; own names, characters, art, maps, music)

Third-person hero brawler + tower defence. The harbour village of Tidewick keeps the Great Lamp lit; each night the
tide drags the Murk ashore to snuff it. Players are Lampkeepers: build contraptions between waves, brawl during them.

## The twists
1. THE TIDE. Every wave has a forecast tide: LOW / MID / HIGH. Low opens extra walking lanes over the seabed. Mid makes
   them wade (slow). High closes them to walkers and brings swimmers and landing rafts. Contraptions standing in water
   are Drenched: half speed, except Storm ones which run 50% faster. Wet enemies take +50% Storm, no burn.
2. SPLICING. Two contraptions of different elements within 7 m are roped together and lend each other their element:
   Iron = +25% damage and armour pierce, Flame = hits ignite, Storm = hits arc to a neighbour, Wind = +20% range and knockback.
   Each hero owns one element, so co-op (or swapping hero in the build phase) makes better defences.

## Heroes (each: primary, secondary, Q, E, R, dodge, 4 contraptions)
- Brigg, bosun (Iron): anchor on a chain. Tank. Storm captain in navy and brass, hat shaped like a hull, one shoulder guarded by an anchor fluke, molten anchor.
- Tansy Wick, lampwright (Flame): a caged sun on a staff. Ranged fire and light. Flame for hair in an iron ring, coral coat, fire tank.
- Fathom, diver (Storm): bubble cannon and eels. Control. Hulking brass suit under a globe of lit water, with the eel at the wheel.
- Pip Merrow, kitewright (Wind): a pinwheel the size of a cartwheel. Fast, double jump and glide. Swallow mask, swallow kite on the back, twin-tailed scarf.
- Sable, gunner (Powder): rifle of glowing lenses. Long range, marks and smoke. Plumed hat, raven mantle with lit tips.
- Nan Morrow, lamp-widow (Spirit): fish-bone lantern and ghost crew. Antler crown of ghost flames, torn veil slung with glass floats, mist at the hem.
- Gasket, boiler (Steam): piston fists. Heat that builds and vents. Orange boiler with fire front and back, smokestack shoulder, a gull in a hard hat.
- Isla, reef-keeper (Bloom): reef scythe and seeds. Roots, walls, healing. Coral fan crown, kelp hair lit at the tips, shell pauldrons.

## Resources
Salvage = build currency. Nerve = ability energy. Rigging = shared build cap. Pearls = meta currency.

## Enemies (the Murk)
Scuttlet (crab fodder), Inkjack (ranged squid), Gulper (puffer bomb), Drifter (flying jelly), Bruiser (hermit crab with
barrel), Hatchguard (lobster with ship's hatch shield), Cantor (nautilus healer), Lurefiend (leaping angler, hunts
heroes), Slick (eel, high tide only), Raft (landing craft, high tide only).
Bosses: Old Hullabaloo (hermit crab in a ship's stern), The Bellwether (angler with a ship's bell), Mother Rime (frost
nautilus), The Undertow (kraken).

## Maps
Cobbler's Quay (lantern streets), Kelpwood Shallows (glowing kelp ravines), Rimebell Shelf (crystal ice and a bell bridge), The Wrackyard (streets of wrecked ships), and Tidewick Harbour, the hub.

## Tech
tools/: Node build. SDF sculpts -> surface nets -> meshopt simplify -> AO bake -> packed binary, embedded in one HTML file.
src/sim: DOM-free simulation (runs headless in Node). src/render: three.js WebGL2, one instanced skinned batch per model.
src/ui, src/input, src/audio. One HTML file out: dist/index.html.
Units are metres, y up. Heroes face +z in model space.

# Version 2 (graphics overhaul + 4 new Keepers). Status notes for whoever picks this up
Why: v1 rendered at 28% of pixels on 2x screens, flat clay surfaces, pink haze. Target: textured, high-contrast stylised PBR, no ink outlines by default.
- Models: every sculpt part has a material id (`mat`), roughness (from `gl`) and metalness (`me`) in vertex attribute aExt. tools/sdf.mjs MATS lists ids;
  colours used in v1 sculpts map to materials through AUTO_MAT.
- Shaders: src/render/shaders.js `lightSurf()` = GGX + env map + light map + shadow + rim. Detail textures are made on the GPU at load
  (src/render/textures.js): uDet array (16 materials, normal.xy / albedo / rough) and ground arrays uGA (albedo.rgb, height), uGN (normal.xy, rough, ao).
- Sky: clouds are raymarched once into an equirect panorama at load, which is also the reflection map.
- Post: SSAO, god rays, bloom, filmic grade per map, sharpen; DOF in the harbour menu.
- New Keepers: sable (Lookout, Powder: trapper-sniper), morrow (Wreck-caller, Spirit: summoner), gasket (Stevedore automaton, Steam: brawler),
  isla (Tide-gardener, Bloom: nature). Splices: powder = splash, spirit = mark (+15% damage taken), steam = +25% rate, bloom = regrow and slow.
- Original characters only. Never model or name anything after another game's heroes.

### Later in version 2
- Foliage: sprig cards cut from a four-part leaf atlas drawn on the GPU at load (`LEAFS` in `textures.js`), alpha-to-coverage edges; ruffled ribbon fronds for kelp (`tools/foliage.mjs`).
- Rocks and sea stacks: ellipsoids cut by scattered planes; moss, sand or snow settles on whatever faces up (`props.mjs`).
- Portraits are baked by `tools/build.mjs` and shipped as pictures, which removed most of the loading time.
- Automatic quality measures real frame time, reacts within about five seconds and ignores single hiccups.
- The Long Dead has its own ship (`tools/sculpt/ghost.mjs`). Rime's boss was eased: bots ended voyages there at 0 to 85% lamp before, 54 to 100% after.

## Difficulty and loot
- Ten levels on every map, opened one at a time by winning the one before: Calm, Choppy, Stormy, Maelstrom, Abyss I to VI. All numbers sit in `DIFFS` (`src/sim/data.js`); saves from before keep their wins.
- Item strength depends on where it was found, not on the Keeper's level: `depthOf` and `budget` in `src/sim/profile.js`. Each level drops items about 1.5 times stronger than the last, with a worst rarity that rises. Deepforged (two perks) only drops in the Abyss.
- First win on a level: one guaranteed better item. Wins pay 3 to 7 prizes. Later maps, waves and bosses add a little.
- `need` is the gear power that gives an even chance or better, measured with computer players (`test/ladder.mjs`, `test/career.mjs`), and shown in the harbour next to your own.
- Changed Murk (`MUTES`): Crusted, Riptide, Brooding, Inkblood, Bell-warded, Tide-fed. One new kind per level from Choppy to Abyss III.
- A Keeper in weak gear counts as wearing 70% of the best-dressed Keeper's (`LEND`), so swapping mid-voyage stays useful.
- Weather per level: `weather()` in `src/render/env.js`. Storm palette up to Maelstrom; the Abyss runs teal, violet, red.
- A wave longer than four and a half minutes turns on the lamp, so no fight can hang.

# Version 3, "Nightfall"
The player called v2 generic and linked two clips of a tower-defence brawler they enjoy. What those clips have and v2 lacked: a close, high camera where
the arena fills the screen; a dark world where effects glow; enemy paths lit on the ground; packed clusters of lively towers; big silhouettes and weapons;
per-tower builds with slots and large numbers; fast ability rotations; a hub you walk around, with practice dummies and a damage meter.
We take the concepts only. Names, characters, maps, shapes, colours, icons and music stay our own.

1. LOOK. Every map is night. The Great Lamp, lanterns, sea-glow and contraptions are the light. Warm lamps against cool Murk. Lanes carry a glowing current
   (`world.js` `_glow`, `plan`); gates are whirlpools in a toothed maw; lamp light is compressed in the shader so pools never bleach the floor.
2. MAPS. Tight arenas: lanes of about 50 to 60 m between tall walls, a court round the lamp, no empty squares. `tools/maps/lib.mjs` has `walk` and `terrace`.
3. FEEL. Hit pauses, wide slashes, trails, splats (`src/render/spells.js` holds the picture for every event); hordes in packs (`HORDE`); kill streaks;
   Murk pushed into deep water drowns. Shown numbers are ten times the internal ones. Rule: effects are shapes, not glare; ring and rune lines are a fixed width in metres.
4. ROTATIONS. Set-up moves PRIME (`prime`), finishers BURST (`det`): `World.burst`, one named burst per element in `BURST`, primed neighbours chain.
   Nerve refills by hitting (`gain`). The ultimate spends a full `flare`, which fills by fighting. Ring and star on the ability icons mark which is which.
5. BUILDS. Sea-glass (`GLASS`, `SOCKETS` in `data.js`; `rollGlass`, `autoFit`, `homeFor` in `profile.js`; effects in `towers.js` `srcOf`, `mood`, `scale`).
   `card()` gives the workshop's numbers and `test/glass.mjs` holds them to what the practice buoys measure.
6. LAMP GIFTS. After each wave the lamp offers three of `GIFTS`; each player takes one for the voyage (`World.offer`, `gift`, `restat`).
7. HARBOUR. The hub is a live world, `mode: 'harbour'` on the map `port`: free salvage, no waves, buoys (`ENEMIES.dummy`), a meter per player, boards at `map.spots`,
   idle Keepers at `spots.cast`. `G.toHub(tab)` opens a board over it, `G.roam()` goes back to walking. A friend's controller joins with A or Start.
8. DISPLAY. One brass console per view, icons painted at boot (`src/ui/paint.js`), the crew deck, and who is coming down each road before the bell.
   Computer partners get a plate, not a view, unless nobody else is playing.

Balance: `tough` in `DIFFS` is the dial for the Murk's health (big ones take it in full, fodder and bosses less). Tune against whole careers
(`node test/career.mjs brigg,pip,sable,tansy+fathom 64 9`), because gear, glass and gifts pile up faster than a single voyage shows; then look at
single levels with `node test/ladder.mjs 0-9 quay,kelp,rime,wrack 2`. `TUNE=1.2` in front scales health for that run only, `GAP` sets the bots' reaction time.
No fight may last for ever: after 270 s a wave gains `fury`, throws and holds wear off, and the same Murk is only thrown three times.

# Version 4, "Dressed for the Occasion"
The player asked for skins, a private copy with endless money, a harder game with a partner, and the feel of a third clip: people with errands in the hub,
a quest tracker, a chart while a map loads, an opening film, livelier animation. As before we take the ideas and make our own people, story and pictures.

1. SKINS. A look is `<keeper>[_<set>][#<colour>]`, for example `brigg_deep#kelp`, and is also the name of the model. Names, prices and glows: `src/sim/looks.js`. What is owned and
   worn: `looks` in the save, rules in `profile.js`. `src/render/looks.js` unpacks outfits only when somebody wears them and recolours them by slot (a main cloth, b second,
   c trim, g glow; eyes and skin never). Skins are for show: they never change a number. Every outfit must read from behind, where the camera is.
   Sculpt one with `tools/sculpt/<set>_<keeper>.mjs`; `node tools/try.mjs <look> out.png` shows it from all sides and in motion. Three sets: Shore Leave, Rimeguard, Deepborn.
   A skin also dresses what its Keeper builds and does. `World.keeper` marks every event, shot and patch of ground with the Keeper behind it. `src/render/style.js` stands between an
   effect and the drawing and swaps colours, particles and shots, and adds the set's own shapes (ice spikes, tentacles, beach toys): write an effect once, in plain colours, and it
   works in every skin. `src/render/trim.js` repaints a contraption in the outfit's colours and the set's materials and fastens on pieces from `tools/sculpt/kit.mjs`; the three
   surface finishes (stripes, snow and ice, stars of the deep) are the `COAT` branches in `shaders.js`. Numbers, element signs and everything the Murk do always look the same.
   Buttons are repainted to match (`ui.ic`), and `sound.js` `skin()` lays a sound of the set under the skill's own. `test/skins.mjs` builds all of it in every skin and colour.
2. ROOM. The page must stay under 16 MiB. Models are packed with one byte per triangle, 12-bit positions and octahedral normals (`tools/pack.mjs`, `src/render/assets.js`).
3. CREWS. `CREW` in `data.js`: how many more Murk, how much tougher, how much harder they hit, for two, three and four Keepers. Alone nothing changes. Measure with
   `node test/ladder.mjs 2,5,8 quay,wrack 2 2` (the last number is the crew). Computer pairs should win about half at the gear a player would have.
4. WILD. After about five minutes in one wave the big Murk run wild (`wild` in `enemies.js`): they stop for nobody and walk over contraptions. Every wave ends.
5. MOVEMENT. `src/render/hero.js`: whole-body key poses for every move (wind-up, strike, follow-through), a gait and idle habits for each Keeper, springs for hats, capes and hair,
   blending between moves. Contraptions are set down from above, top half a beat after the bottom, and thump (`set` event).
6. CAMERA SHOTS. `src/game/cine.js`: the flight down the Murk's road, a boss arriving, the last look, leaning in to talk, and the five-shot opening. Any key ends one. The
   switch is in Settings (`shots`), and people who ask their system for less motion start with it off. Tests set `TW_STILL`.
7. PEOPLE. `src/sim/story.js`: who they are, what they say, fourteen errands in order, and what each pays. An errand counts what the save already counts, so nothing has to be done twice.
   Models in `tools/sculpt/folk.mjs`, places in `spots.folk` of `port.mjs`.
8. THE OWNER'S COPY. `tools/build.mjs` also writes `dist/owner.html`, the same game with one flag. It adds the Tester tab and keeps the save from before testing. The public page drops the
   flag's switches from any save it opens. Never publish it on the public site; it is git-ignored.
