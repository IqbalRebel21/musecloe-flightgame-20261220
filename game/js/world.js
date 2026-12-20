// world.js — the Coral Archipelago: islands, heightfield, city, runway, sky palettes.
// Everything is procedural and deterministic: the same seed always builds the same sea.

export const WORLD_R = 5200;           // playable radius, metres
export const RUNWAY = { x: 0, z: 0, heading: 0, length: 620, width: 46, elev: 26 };

// Island table: centre, radius, peak height, character. One row = one recognisable place.
export const ISLANDS = [
  { name: "Home Cay",    x: 0,     z: 0,     r: 980,  h: 74,  kind: "home" },
  { name: "Port Saffron",x: 1750,  z: 1500,  r: 1050, h: 96,  kind: "city" },
  { name: "Mount Veska", x: -1900, z: 2300,  r: 1250, h: 430, kind: "volcano" },
  { name: "Palm Sisters",x: -1500, z: -900,  r: 760,  h: 58,  kind: "palm" },
  { name: "Kite Reef",   x: 1500,  z: -1400, r: 700,  h: 44,  kind: "reef" },
  { name: "Gull Rock",   x: 400,   z: 3000,  r: 820,  h: 210, kind: "rock" },
  { name: "Ember Atoll", x: -2600, z: 300,   r: 900,  h: 120, kind: "atoll" },
  { name: "Lantern Isle",x: 2700,  z: 400,   r: 780,  h: 150, kind: "lantern" },
];

export const PALETTES = {
  day:    { skyTop:"#1b7fd4", skyMid:"#57b6e8", skyLow:"#cdeffb", sun:"#fff3b0", sunX:.78, sunY:.16,
            sea:"#1288b0", seaDeep:"#0f749c", foam:"#bdf3ff", haze:"rgba(190,235,255,.55)" },
  golden: { skyTop:"#3a4a9e", skyMid:"#e2703a", skyLow:"#ffd98a", sun:"#ffdf8e", sunX:.16, sunY:.34,
            sea:"#176b8a", seaDeep:"#125a76", foam:"#ffd9a0", haze:"rgba(255,190,120,.5)" },
  dusk:   { skyTop:"#1c2450", skyMid:"#6a3d8f", skyLow:"#ff9e7a", sun:"#ffb37a", sunX:.84, sunY:.42,
            sea:"#174a70", seaDeep:"#123e60", foam:"#c9a8ff", haze:"rgba(200,150,220,.45)" },
};

function hash2(x, z) {
  let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
export { hash2 };

// Smooth value noise, two octaves — the wrinkles on every hillside.
function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// Terrain height in metres. Sea level is 0; negative is seabed (drawn as water).
export function terrainHeight(x, z) {
  let h = -26;
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dz = z - isl.z;
    const d = Math.sqrt(dx * dx + dz * dz) / isl.r;
    if (d >= 1.35) continue;
    const dome = Math.max(0, 1 - d * d);
    let local = isl.h * dome * dome * (3 - 2 * dome);
    if (isl.kind === "volcano" || isl.kind === "rock") {
      local *= 0.8 + 0.34 * noise(x / 260, z / 260);           // craggy flanks
      const crater = Math.max(0, 1 - d * 4.2);
      if (isl.kind === "volcano") local -= isl.h * 0.34 * crater * crater;
    } else {
      local *= 0.82 + 0.36 * noise(x / 340, z / 340);
    }
    if (local > h) h = local - 14 * Math.max(0, d - 0.92) * 8;  // beaches shelve into the sea
  }
  // Flatten Home Cay around the runway so landings have somewhere honest to happen.
  const rx = Math.abs(x - RUNWAY.x), rz = Math.abs(z - RUNWAY.z);
  if (rx < 360 && rz < RUNWAY.length / 2 + 620) {
    const t = Math.min(1, Math.max(rx / 360, rz / (RUNWAY.length / 2 + 620)));
    const s = t * t * (3 - 2 * t);
    h = h * s + RUNWAY.elev * (1 - s);
  }
  return h;
}

// Ground colour by height, slope and a checker of field plots on low land.
export function groundColor(x, z, h, slope, pal) {
  const plot = (Math.floor(x / 150) + Math.floor(z / 150)) % 2 === 0;
  if (h < 1.5) return slope > 0.5 ? pal.foam : (hash2(Math.floor(x/90), Math.floor(z/90)) > .88 ? pal.seaDeep : pal.sea);
  if (h < 7)   return "#f2d492";                                   // sand
  if (h < 46)  return plot ? "#43b34d" : "#4fbc57";                // fields
  if (h < 110) return plot ? "#319544" : "#3aa34e";                // forest green
  if (h < 210) return slope > 0.9 ? "#8a7a68" : "#4d7a44";         // high pasture / crag
  if (h < 330) return slope > 0.7 ? "#7d7268" : "#9a8d7c";         // rock
  return "#f4f8ff";                                                // snow cap
}

// City blocks for Port Saffron + Lantern Isle, generated once from the seed.
export function buildCity() {
  const blocks = [];
  let s = 1234567;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const isl of ISLANDS) {
    if (isl.kind !== "city" && isl.kind !== "lantern") continue;
    const count = isl.kind === "city" ? 150 : 60;
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * isl.r * 0.52;
      const x = isl.x + Math.cos(a) * rr, z = isl.z + Math.sin(a) * rr;
      const base = terrainHeight(x, z);
      if (base < 4) continue;
      blocks.push({ x, z, base, w: 34 + rnd() * 42, d: 34 + rnd() * 42,
        h: 26 + rnd() * rnd() * (isl.kind === "city" ? 150 : 80),
        hue: ["#f6e3c5", "#f2b880", "#e88f6a", "#f9f0dc", "#d9e6ee", "#f4c95d"][Math.floor(rnd() * 6)],
        roof: ["#b84a32", "#8f3b2c", "#c96f4a", "#5d7d8c"][Math.floor(rnd() * 4)] });
    }
  }
  return blocks;
}

// Palm / pine scatter, sampled on a jittered grid so forests read as forests.
export function buildTrees() {
  const trees = [];
  for (let gx = -34; gx <= 34; gx++) for (let gz = -34; gz <= 34; gz++) {
    const x = gx * 150 + (hash2(gx, gz) - .5) * 110;
    const z = gz * 150 + (hash2(gz, gx * 3) - .5) * 110;
    const h = terrainHeight(x, z);
    if (h < 6 || h > 190) continue;
    if (Math.abs(x) < 200 && z > -1500 && z < 620) continue;        // strip + approach corridor clear
    const near = ISLANDS.find(i => Math.hypot(x - i.x, z - i.z) < i.r * 0.6);
    trees.push({ x, z, base: h, s: 0.8 + hash2(gx * 7, gz) * 0.9,
      palm: !near || near.kind === "palm" || near.kind === "home" || near.kind === "reef" });
  }
  return trees;
}

export function buildBoats() {
  const boats = [];
  let s = 987654;
  const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) {
    const x = (rnd() - .5) * 7600, z = (rnd() - .5) * 7600;
    if (terrainHeight(x, z) > -4) continue;
    boats.push({ x, z, a: rnd() * Math.PI * 2, sail: ["#ffffff", "#ffd166", "#ff8fa3", "#8be9fd"][i % 4] });
  }
  return boats;
}

export function buildClouds() {
  const clouds = [];
  let s = 24680;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) {
    clouds.push({ x: (rnd() - .5) * 9000, z: (rnd() - .5) * 9000,
      alt: 420 + rnd() * 520, s: 90 + rnd() * 190, drift: 2 + rnd() * 4 });
  }
  return clouds;
}
