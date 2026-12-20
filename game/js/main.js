// main.js — game loop, keyboard + mouse input, state machine, curated shot scenes.
import { PALETTES, buildCity, buildTrees, buildBoats, buildClouds } from "./world.js";
import { MISSIONS, newFlight, stepFlight, clamp } from "./flight.js";
import { drawScene, W, H } from "./render.js";
import { drawHud, drawTitle, drawBriefing, drawEnd, drawPaused, drawPopups } from "./hud.js";
import { initAudio, engineSound, sfx, toggleMute } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const world = { city: buildCity(), trees: buildTrees(), boats: buildBoats(), clouds: buildClouds() };

const params = new URLSearchParams(location.search);
const shot = params.get("shot");

let mode = "title";                 // title | flying | paused | end
let selected = 0;
let f = scenicFlight(0);
let endKind = "complete";
let briefT = 0;
let popups = [];
let best = 0;
try { best = Number(localStorage.getItem("coral-skies:best") || 0) || 0; } catch (e) { best = 0; }

function scenicFlight(mission) {
  const s = newFlight(mission);
  Object.assign(s, { x: 160, z: 60, alt: 238, heading: 0.42, bank: 0.16, pitch: 0.04,
    speed: 57, throttle: 0.78, fuel: 88, score: 800, time: 74, onGround: false });
  return s;
}

// Curated screenshot scenes: real game states, chosen at their most readable moment.
function applyShot(name) {
  if (name === "cover") {
    f = scenicFlight(0);
    Object.assign(f, { x: 215, z: 275, alt: 218, heading: 0.16, bank: 0.24, pitch: 0.05 });
    mode = "flying";
  } else if (name === "storm") {
    f = scenicFlight(4);
    Object.assign(f, { x: 330, z: 1850, alt: 348, heading: 0.46, bank: -0.52, pitch: 0.02,
      obj: 1, score: 1450, fuel: 63, damage: 14, time: 168 });
    mode = "flying";
  } else if (name === "landing") {
    f = scenicFlight(0);
    Object.assign(f, { x: -150, z: -780, alt: 165, heading: 0.09, bank: 0.06, pitch: -0.07,
      obj: 3, speed: 33, throttle: 0.24, score: 2400, fuel: 71, time: 246 });
    mode = "flying";
  } else if (name === "title") {
    f = scenicFlight(0);
    Object.assign(f, { x: 700, z: 500, alt: 290, heading: 0.62, bank: 0.2, pitch: 0.03 });
    selected = 0;
    mode = "title";
  }
}
if (shot) applyShot(shot);

// ---- Input -------------------------------------------------------------------
const keys = new Set();
let mouse = { x: W / 2, y: H / 2, active: false, down: false };

addEventListener("keydown", e => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  initAudio();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === "KeyM") { toggleMute(); return; }
  if (mode === "title") {
    if (e.code === "ArrowUp" || e.code === "KeyW") { selected = (selected + MISSIONS.length - 1) % MISSIONS.length; f = scenicFlight(selected); sfx.click(); }
    if (e.code === "ArrowDown" || e.code === "KeyS") { selected = (selected + 1) % MISSIONS.length; f = scenicFlight(selected); sfx.click(); }
    if (e.code === "Enter" || e.code === "Space") startSortie(selected);
  } else if (mode === "flying") {
    if (e.code === "KeyP" || e.code === "Escape") mode = "paused";
    if (e.code === "KeyR") startSortie(f.mission);
  } else if (mode === "paused") {
    if (e.code === "KeyP" || e.code === "Enter") mode = "flying";
    if (e.code === "KeyR") startSortie(f.mission);
    if (e.code === "Escape") toTitle();
  } else if (mode === "end") {
    if (e.code === "Enter") startSortie(endKind === "crashed" ? f.mission : Math.min(f.mission + 1, MISSIONS.length - 1));
    if (e.code === "KeyR") startSortie(f.mission);
    if (e.code === "Escape") toTitle();
  }
});
addEventListener("keyup", e => keys.delete(e.code));

function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
canvas.addEventListener("pointermove", e => { const p = canvasPos(e); mouse.x = p.x; mouse.y = p.y; mouse.active = true; });
canvas.addEventListener("pointerdown", e => {
  initAudio(); mouse.down = true;
  const p = canvasPos(e); mouse.x = p.x; mouse.y = p.y; mouse.active = true;
  if (mode === "title") {
    // Click a sortie row to select it; click again (or the lit row) to take off.
    const row = Math.floor((p.y - 261) / 47);
    if (p.x < 540 && row >= 0 && row < MISSIONS.length) {
      if (row === selected) startSortie(selected);
      else { selected = row; f = scenicFlight(selected); sfx.click(); }
    } else startSortie(selected);
  } else if (mode === "end") startSortie(endKind === "crashed" ? f.mission : Math.min(f.mission + 1, MISSIONS.length - 1));
});
addEventListener("pointerup", () => mouse.down = false);
canvas.addEventListener("wheel", e => {
  e.preventDefault();
  if (mode === "flying") f.throttle = clamp(f.throttle - Math.sign(e.deltaY) * 0.07, 0, 1);
}, { passive: false });

function startSortie(idx) {
  selected = idx;
  f = newFlight(idx);
  mode = "flying";
  briefT = 7;
  popups = [];
  sfx.click();
}
function toTitle() { mode = "title"; f = scenicFlight(selected); }

function readInput() {
  let bank = 0, pitch = 0, throttleDelta = 0;
  if (keys.has("ArrowLeft") || keys.has("KeyA")) bank -= 1;
  if (keys.has("ArrowRight") || keys.has("KeyD")) bank += 1;
  if (keys.has("ArrowUp") || keys.has("KeyW")) pitch += 1;
  if (keys.has("ArrowDown") || keys.has("KeyS")) pitch -= 1;
  if (keys.has("ShiftLeft") || keys.has("ShiftRight")) throttleDelta += 1;
  if (keys.has("ControlLeft") || keys.has("ControlRight")) throttleDelta -= 1;
  if (bank === 0 && pitch === 0 && mouse.active && mode === "flying") {
    // Mouse steering: offset from centre banks and pitches the aircraft.
    bank = clamp((mouse.x - W / 2) / 340, -1, 1);
    pitch = clamp((H / 2 - 40 - mouse.y) / 260, -1, 1);
    if (Math.abs(bank) < 0.08) bank = 0;
    if (Math.abs(pitch) < 0.08) pitch = 0;
  }
  const drop = keys.has("Space");
  if (drop) keys.delete("Space");            // one crate per press
  return { bank, pitch, throttleDelta, drop };
}

// ---- Loop --------------------------------------------------------------------
let last = performance.now(), tGlobal = 0;
function loop(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  tGlobal += dt;

  if (mode === "flying" && !shot) {
    const events = stepFlight(f, readInput(), dt);
    for (const ev of events) handleEvent(ev);
    if (briefT > 0) briefT -= dt;
    if (f.state === "crashed") finishRun("crashed");
    else if (f.state === "complete") finishRun("complete");
  }
  for (const p of popups) p.age += dt;
  popups = popups.filter(p => p.age < 1.6);

  const pal = PALETTES[MISSIONS[f.mission].palette];
  const cam = drawScene(ctx, f, world, pal, tGlobal);
  if (mode === "title") drawTitle(ctx, f, selected, best);
  else {
    drawHud(ctx, f, cam, tGlobal);
    drawPopups(ctx, popups);
    if (mode === "flying" && briefT > 0) drawBriefing(ctx, f);
    if (mode === "paused") drawPaused(ctx);
    if (mode === "end") drawEnd(ctx, f, endKind);
  }
  engineSound(f.throttle, clamp(f.speed / 80, 0, 1), mode === "flying" && !shot);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

function handleEvent(ev) {
  if (ev.startsWith("objective:")) {
    sfx.ring();
    popups.push({ text: `+${ev.split(":")[1]}`, age: 0 });
  } else if (ev === "drop") sfx.drop();
  else if (ev === "splash") sfx.splash();
  else if (ev === "touchdown") { sfx.thud(); popups.push({ text: "TOUCHDOWN", age: 0 }); }
  else if (ev === "rough") sfx.thud();
  else if (ev === "crash") { sfx.thud(); sfx.alarm(); }
}

function finishRun(kind) {
  endKind = kind;
  mode = "end";
  if (kind === "complete") {
    sfx.fanfare();
    const total = f.score + Math.round(f.fuel * 6) + Math.round((100 - f.damage) * 4);
    if (total > best) {
      best = total;
      try { localStorage.setItem("coral-skies:best", String(best)); } catch (e) { /* private mode */ }
    }
  }
}
