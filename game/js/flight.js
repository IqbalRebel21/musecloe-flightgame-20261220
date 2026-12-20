// flight.js — aircraft physics, the six courier sorties, fuel, damage and scoring.
import { terrainHeight, RUNWAY, WORLD_R } from "./world.js";

// Six sorties, six different jobs. Each is a chain of objectives over the archipelago.
export const MISSIONS = [
  { name: "First Post", palette: "day", brief: "Thread the gold rings to Port Saffron, then come home.",
    fuel: 100, objectives: [
      { type: "ring", x: 420, z: 780, alt: 210, r: 62, label: "Ring 1 · climb out" },
      { type: "ring", x: 980, z: 1180, alt: 260, r: 58, label: "Ring 2 · over the strait" },
      { type: "ring", x: 1520, z: 1420, alt: 300, r: 54, label: "Ring 3 · Port Saffron" },
      { type: "land", label: "Land back on Home Cay" } ] },
  { name: "Medicine Drop", palette: "day", brief: "Drop the crate on the red buoy target off Kite Reef. SPACE to drop.",
    fuel: 100, objectives: [
      { type: "ring", x: 700, z: -620, alt: 240, r: 58, label: "Ring · southbound" },
      { type: "drop", x: 1500, z: -1250, alt: 0, r: 130, label: "Drop zone · Kite Reef" },
      { type: "land", label: "Land back on Home Cay" } ] },
  { name: "Volcano Postcard", palette: "golden", brief: "Fly a low photo pass past Mount Veska's crater. Stay under 520 m near the peak.",
    fuel: 95, objectives: [
      { type: "ring", x: -800, z: 1100, alt: 330, r: 60, label: "Ring · golden hour" },
      { type: "photo", x: -1900, z: 2300, alt: 520, r: 520, label: "Photo pass · crater" },
      { type: "ring", x: -900, z: 900, alt: 300, r: 56, label: "Ring · homeward" },
      { type: "land", label: "Land back on Home Cay" } ] },
  { name: "Lantern Run", palette: "dusk", brief: "Dusk delivery: three lit rings to Lantern Isle, crate on the harbour target.",
    fuel: 90, objectives: [
      { type: "ring", x: 1100, z: 250, alt: 250, r: 54, label: "Ring 1 · dusk" },
      { type: "ring", x: 2000, z: 380, alt: 290, r: 50, label: "Ring 2 · lanterns below" },
      { type: "drop", x: 2700, z: 420, alt: 300, r: 120, label: "Harbour drop" },
      { type: "land", label: "Land back on Home Cay" } ] },
  { name: "Storm Gates", palette: "dusk", brief: "Crosswind gates around Gull Rock. Small rings, big gusts — throttle discipline wins.",
    fuel: 85, wind: 9, objectives: [
      { type: "ring", x: 150, z: 1500, alt: 300, r: 46, label: "Gate 1" },
      { type: "ring", x: 700, z: 2400, alt: 360, r: 44, label: "Gate 2" },
      { type: "ring", x: 250, z: 3200, alt: 400, r: 44, label: "Gate 3 · Gull Rock" },
      { type: "ring", x: -350, z: 2300, alt: 340, r: 46, label: "Gate 4" },
      { type: "land", label: "Land back on Home Cay" } ] },
  { name: "The Long Round", palette: "golden", brief: "Every island, one tank. Rings, a drop, a photo pass — then grease the landing.",
    fuel: 80, wind: 5, objectives: [
      { type: "ring", x: -1200, z: -500, alt: 240, r: 54, label: "Palm Sisters" },
      { type: "drop", x: -2500, z: 350, alt: 0, r: 125, label: "Ember Atoll drop" },
      { type: "photo", x: -1900, z: 2300, alt: 500, r: 560, label: "Veska photo pass" },
      { type: "ring", x: 400, z: 3000, alt: 420, r: 52, label: "Gull Rock" },
      { type: "ring", x: 1750, z: 1500, alt: 300, r: 52, label: "Port Saffron" },
      { type: "land", label: "Land back on Home Cay" } ] },
];

export function newFlight(missionIdx) {
  const m = MISSIONS[missionIdx];
  return {
    mission: missionIdx, obj: 0, state: "flying",
    x: 0, z: -RUNWAY.length / 2 - 60, alt: RUNWAY.elev + 6,
    heading: 0, pitch: 0, bank: 0, speed: 0, vspeed: 0, throttle: 0,
    fuel: m.fuel, damage: 0, score: 0, time: 0, cargo: true,
    message: "", messageT: 0, shake: 0, stall: false, onGround: true,
    crates: [], splashes: [], sparks: [], trail: [],
  };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export { clamp };

// One physics step. input: {bank, pitch, throttleDelta, drop} each in -1..1 / boolean.
// Returns event strings the caller turns into sound and score popups.
export function stepFlight(f, input, dt) {
  const events = [];
  const m = MISSIONS[f.mission];
  f.time += dt;
  if (f.messageT > 0) f.messageT -= dt;

  // Throttle and engine: fuel burn grows with throttle squared — discipline pays.
  f.throttle = clamp(f.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  if (f.fuel <= 0) f.throttle = 0;
  f.fuel = Math.max(0, f.fuel - dt * (0.1 + f.throttle * f.throttle * 0.42));

  // Airspeed chases throttle, trades against climb, bleeds in hard turns.
  const targetSpeed = 16 + f.throttle * 62;                       // m/s, ~31..152 kt
  f.speed += (targetSpeed - f.speed) * Math.min(1, dt * 0.55);
  f.speed -= Math.sin(f.pitch) * 9.8 * dt * 0.9;
  f.speed -= Math.abs(f.bank) * 3.2 * dt;
  f.speed = clamp(f.speed, 0, 92);
  f.stall = !f.onGround && f.speed < 24;

  // Attitude: bank turns the nose, pitch climbs or dives. Controls answer at every speed.
  const authority = clamp(f.speed / 46, 0.25, 1.15);
  f.bank += (input.bank * 0.95 - f.bank) * Math.min(1, dt * 4.2);
  f.pitch += (input.pitch * 0.42 - f.pitch) * Math.min(1, dt * 3.4);
  if (f.stall) f.pitch -= dt * 0.55;                              // nose drops in a stall
  f.heading += Math.sin(f.bank) * 0.62 * authority * dt;

  const wind = m.wind || 0;
  const gust = wind ? Math.sin(f.time * 0.7) * wind : 0;
  const vx = Math.sin(f.heading) * f.speed + gust;
  const vz = Math.cos(f.heading) * f.speed;
  f.x += vx * dt; f.z += vz * dt;
  f.vspeed = Math.sin(f.pitch) * f.speed * 0.92 - (f.stall ? 7 : 0);
  f.alt += f.vspeed * dt;

  // World edge: a firm headwind pushes you back toward the islands.
  const distC = Math.hypot(f.x, f.z);
  if (distC > WORLD_R) {
    f.x *= WORLD_R / distC; f.z *= WORLD_R / distC;
    if (f.messageT <= 0) { f.message = "Turn back — open ocean, no fuel stops out there!"; f.messageT = 2.4; }
  }

  // Ground contact: runway landing, rough landing, water, or a crash.
  const ground = Math.max(terrainHeight(f.x, f.z), 0);
  const overRunway = Math.abs(f.x - RUNWAY.x) < RUNWAY.width / 2 + 6 &&
                     Math.abs(f.z - RUNWAY.z) < RUNWAY.length / 2;
  if (f.alt <= ground + 3) {
    f.alt = ground + 3;
    const gentle = f.vspeed > -9 && Math.abs(f.bank) < 0.38;
    if (f.onGround) {
      f.pitch *= 0.8;
      if (f.speed > 30 && f.pitch > 0.03) f.onGround = false;     // lifted off
      // Rolled to a stop on the strip with the landing objective active: sortie done.
      if (overRunway && currentObjective(f)?.type === "land" && f.speed < 30 && f.time > 25) {
        completeObjective(f, events, 600 + Math.round((100 - f.damage) * 2));
      }
    } else if (overRunway && gentle && f.speed < 58) {
      f.onGround = true; f.pitch = 0; events.push("touchdown");
      say(f, "Touchdown! Roll her to a stop on the strip.");
    } else if (ground > 2 && gentle && f.speed < 40) {
      f.onGround = true; f.damage += 12; f.shake = 0.5; events.push("rough");
      say(f, "Rough field landing — airframe bent (+12 damage). Take off and use the strip!");
    } else {
      f.damage = 100; f.state = "crashed"; f.shake = 1; events.push("crash");
    }
    if (f.onGround) f.speed = Math.max(0, f.speed - dt * (f.throttle > 0.6 ? -6 : 14));
  } else if (f.alt > ground + 14) f.onGround = false;

  // Cargo drop: the crate falls with your momentum; judge where it lands.
  if (input.drop && f.cargo && !f.onGround) {
    f.cargo = false;
    f.crates.push({ x: f.x, z: f.z, alt: f.alt - 4, vx, vz, va: f.vspeed - 2 });
    events.push("drop");
  }
  for (const c of f.crates) {
    c.va -= 9.8 * dt; c.x += c.vx * dt; c.z += c.vz * dt; c.alt += c.va * dt;
    c.vx *= (1 - dt * 0.35); c.vz *= (1 - dt * 0.35);
    if (c.alt <= Math.max(terrainHeight(c.x, c.z), 0) && !c.done) {
      c.done = true;
      const o = currentObjective(f);
      if (o?.type === "drop") {
        const d = Math.hypot(c.x - o.x, c.z - o.z);
        if (d < o.r) { completeObjective(f, events, Math.round(500 + (1 - d / o.r) * 500)); }
        else { say(f, `Crate down ${Math.round(d)} m from the target — a spare is loaded.`); f.cargo = true; events.push("splash"); }
      } else events.push("splash");
    }
  }
  f.crates = f.crates.filter(c => !c.done || f.time % 1 < 0.98);

  // Ring and photo objectives complete by flying through / past them.
  const o = currentObjective(f);
  if (o && (o.type === "ring" || o.type === "photo")) {
    const d = Math.hypot(f.x - o.x, f.z - o.z);
    if (o.type === "ring" && d < o.r && Math.abs(f.alt - o.alt) < o.r * 1.05 && !f.onGround) {
      const centred = 1 - Math.min(1, Math.abs(f.alt - o.alt) / o.r);
      completeObjective(f, events, Math.round(400 + centred * 400 + f.speed * 2));
    } else if (o.type === "photo" && d < o.r && f.alt < o.alt + 90 && !f.onGround) {
      completeObjective(f, events, 800); say(f, "Postcard shot in the can!");
    }
  }

  if (f.damage >= 100 && f.state === "flying") { f.state = "crashed"; events.push("crash"); }
  if (f.shake > 0) f.shake = Math.max(0, f.shake - dt * 1.6);
  return events;
}

export function currentObjective(f) { return MISSIONS[f.mission].objectives[f.obj] || null; }

function say(f, text) { f.message = text; f.messageT = 3.4; }

function completeObjective(f, events, points) {
  f.score += points;
  f.obj += 1;
  f.cargo = true;                                                 // fresh crate for the next drop
  events.push("objective:" + points);
  const next = currentObjective(f);
  say(f, next ? `Objective complete (+${points}). Next: ${next.label}` : `All objectives complete (+${points})!`);
  if (!next) { f.state = "complete"; events.push("complete"); }
}

export function finishScore(f) {
  const fuelBonus = Math.round(f.fuel * 6);
  const hullBonus = Math.round((100 - f.damage) * 4);
  const timeBonus = Math.max(0, Math.round(900 - f.time * 2));
  return { fuelBonus, hullBonus, timeBonus, total: f.score + fuelBonus + hullBonus + timeBonus };
}
