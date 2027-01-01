# Tidewick

An original third-person tower-defence brawler for one to four players on one screen. Keep the Great Lamp lit while the
tide floods and drains the battlefield between waves.

- **Walk the harbour** between voyages: hit practice buoys with a live damage meter, try contraptions for free, swap Keepers, let friends drop in.
- **Rotations.** Set-up moves prime the Murk, finishers burst them, and bursts chain from one to the next. Eight Keepers, eight elements.
- **Builds.** 32 contraptions with three sockets each. Sixteen kinds of sea-glass change how they fight.
- **Lamp gifts.** After each wave the lamp offers three; take one for the rest of the voyage.
- Four maps, ten difficulty levels each, and the endless Long Night.

**Play it: https://lyletayag56-bot.github.io/tidewick/**

Or open `dist/index.html` in any modern browser. It is one self-contained file and needs no server.

## Build

    npm install
    npm i -D playwright && npx playwright install chromium   # optional: menu portraits and the browser tests
    npm run assets   # sculpts every model and map from code (cached; first run about 70 s)
    npm run build    # writes dist/index.html (draws the menu portraits once in a headless browser, about 35 s when models change)

## Put it online

    npm run site     # writes site/: the finished game plus tab icon and link preview

GitHub Pages serves the `gh-pages` branch, which holds only the contents of `site/`.

## Test

    node test/rules.mjs      # tide, splicing, lanes, abilities, bursts, gifts, all 32 contraptions, saves
    node test/glass.mjs      # sea-glass, and the workshop's numbers against the practice buoys
    npm test                 # bots play 36 missions: every Keeper on every map, teams of four, and the Long Night
    node test/ladder.mjs     # bots at every difficulty level, in the gear a player would have by then
    node test/career.mjs     # whole careers from a new save to Abyss VI
    node test/audio.mjs      # renders every sound offline and checks levels
    node test/e2e.mjs out    # plays the built page with real clicks and keys
    node test/levels.mjs out # picking, winning and unlocking difficulty levels
    node test/harbour.mjs out # walking the harbour, boards, sockets, setting sail and coming home
    node test/devices.mjs out [pads|touch]  # controllers and touch
    node test/shots.mjs out [scenario]  # screenshots

## Where things live

- `tools/sculpt/`  models, written as signed-distance shapes (`hero_*.mjs` are the eight Keepers); `tools/figure.mjs` faces, hands,
  hair, cloth; `tools/foliage.mjs` leaves and roofs; `tools/maps/`  the four maps and the harbour; `tools/play.mjs` staged pictures of the real game
- `src/sim/`       game rules, free of any browser code; all numbers are in `src/sim/data.js`
- `src/render/`    lighting (`shaders.js`), surface textures made on the GPU (`textures.js`), clouds (`sky.js`), frame (`engine.js`),
  animation and effects; `src/ui/`, `src/input/`, `src/audio/`
- `DESIGN.md`      the design in one page

Fonts: Sansita and Alegreya Sans (SIL OFL, licences in `assets/fonts`). Renderer: three.js (MIT).
