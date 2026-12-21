# CORAL SKIES — Island Courier

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/IqbalRebel21/musecloe-flightgame-20261220/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/IqbalRebel21/musecloe-flightgame-20261220/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

A chase-view seaplane courier game over a bright procedural archipelago.
Every sortie chains 3 missions — a 5-ring gold run, 3 parachute parcel
drops on lit island pads, then a storm glide-path landing on Ember Strip —
and sorties repeat in 3 lights (ember dusk, teal dawn, bright turquoise
day) with gusts, balloons, bird flocks and storm cells as hazards. Fuel
burn grows with throttle squared and the hull remembers every rough
arrival, so a sortie is a chain of decisions, not just a joyride.

## Play

Serve `game/` with any static HTTP server and open it in desktop Chrome:

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080
```

No build step, no network requests: every file the game loads lives under
`game/`, and all art and sound are generated in code.

## Controls

- **Mouse** steers (offset from centre banks and pitches); wheel trims throttle
- **WASD / arrows** pitch and bank
- **Shift / Ctrl** throttle up / down
- **Space** drop the crate · **P** pause · **R** restart sortie · **M** mute
- **↑ ↓ + Enter** choose and start a sortie on the title screen

## Instruments

Compass strip with digital heading, speed and altitude tapes, artificial
horizon, fuel and hull bars, mission card with objective distance, and a
target marker that clamps to the screen edge when the objective is behind you.

## Layout

- `game/js/world.js` — missions, spawning, projection, gusts
- `game/js/archipelago.js` — 3 biome palettes, 5 named landmarks, boat fleet, route, ranks, landing grades
- `game/js/flight.js` — physics, the six sorties, fuel, damage, scoring
- `game/js/render.js` — pseudo-3D terrain, runway, rings, the seaplane
- `game/js/hud.js` — lit instruments and screens
- `game/js/audio.js` — synthesised engine, wind and effects (WebAudio)
- `game/js/main.js` — loop, input, state machine, screenshot scenes
- `main.ts` — copies `game/` + `screenshots/` to `/output`, writes the dossier

Screenshot scenes: `?shot=cover`, `?shot=storm`, `?shot=landing`, `?shot=volcano`
(see `shots.json`).

## License

MIT — see `LICENSE`.
