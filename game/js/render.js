// render.js — pseudo-3D chase view: projected heightfield archipelago, city, rings,
// runway, clouds, and the courier seaplane drawn large in frame. Screenshot-first:
// bright terrain fills the frame, the aircraft is the focal point, the target is ahead.
import { terrainHeight, groundColor, hash2, RUNWAY, ISLANDS } from "./world.js";
import { MISSIONS, currentObjective, clamp } from "./flight.js";

export const W = 1280, H = 720;
const FOCAL = 800;

export function makeCamera(f) {
  const sinH = Math.sin(f.heading), cosH = Math.cos(f.heading);
  const horizon = 292 + f.pitch * 300 + Math.sin(f.bank) * 26;
  const camAlt = f.alt + 11;
  return {
    horizon, sinH, cosH,
    project(x, z, alt) {
      const dx = x - f.x, dz = z - f.z;
      const fwd = dx * sinH + dz * cosH;
      const right = dx * cosH - dz * sinH;
      if (fwd < 8) return null;
      return { x: W / 2 + (right / fwd) * FOCAL, y: horizon + ((camAlt - alt) / fwd) * FOCAL,
               fwd, scale: FOCAL / fwd };
    },
  };
}

export function drawScene(ctx, f, world, pal, t) {
  const cam = makeCamera(f);
  drawSky(ctx, pal, f, t);
  drawTerrain(ctx, f, cam, pal);
  const objs = collectObjects(ctx, f, cam, world);
  objs.sort((a, b) => b.fwd - a.fwd);
  for (const o of objs) o.draw();
  drawRunway(ctx, cam, t);
  drawClouds(ctx, f, cam, world, t);
  drawObjectives(ctx, f, cam, t);
  drawPlaneShadow(ctx, f, cam);
  drawPlane(ctx, f, t);
  return cam;
}

function drawSky(ctx, pal, f, t) {
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  g.addColorStop(0, pal.skyTop); g.addColorStop(0.55, pal.skyMid); g.addColorStop(1, pal.skyLow);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Sun with a warm halo, offset by bank so the sky feels attached to the aircraft.
  const sx = pal.sunX * W - Math.sin(f.bank) * 60, sy = pal.sunY * H + f.pitch * 120;
  const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, 190);
  halo.addColorStop(0, pal.sun); halo.addColorStop(0.18, pal.sun + "cc"); halo.addColorStop(1, "rgba(255,240,200,0)");
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(sx, sy, 190, 0, 7); ctx.fill();
  ctx.fillStyle = "#fffbe8"; ctx.beginPath(); ctx.arc(sx, sy, 34, 0, 7); ctx.fill();
  // Distant island silhouettes on the horizon line.
  ctx.fillStyle = "rgba(20,70,95,.2)";
  for (let i = 0; i < 7; i++) {
    const bx = ((i * 271 + 90 - f.heading * 180) % (W + 420) + W + 420) % (W + 420) - 210;
    const bh = 16 + hash2(i, 7) * 34, bw = 190 + hash2(i, 3) * 220;
    ctx.beginPath();
    ctx.moveTo(bx - bw / 2, 306); ctx.quadraticCurveTo(bx, 306 - bh * 2, bx + bw / 2, 306);
    ctx.closePath(); ctx.fill();
  }
  // Birds: little gull chevrons drifting across the sky.
  ctx.strokeStyle = "rgba(20,50,70,.75)"; ctx.lineWidth = 2.4; ctx.lineCap = "round";
  for (let i = 0; i < 9; i++) {
    const bx = ((i * 173 + t * (14 + i * 3)) % (W + 120)) - 60;
    const by = 92 + (i % 4) * 34 + Math.sin(t * 2 + i) * 5;
    const flap = Math.sin(t * 7 + i * 1.7) * 5;
    ctx.beginPath();
    ctx.moveTo(bx - 11, by + flap); ctx.quadraticCurveTo(bx - 4, by - 4, bx, by);
    ctx.quadraticCurveTo(bx + 4, by - 4, bx + 11, by + flap); ctx.stroke();
  }
}

// Heightfield as a perspective quad mesh in camera space, far rows first.
function drawTerrain(ctx, f, cam, pal) {
  const rows = [];
  let d = 55;
  while (d < 4600) { rows.push(d); d *= 1.14; }
  const COLS = 34;
  const grid = rows.map(depth => {
    const pts = [];
    for (let c = 0; c <= COLS; c++) {
      const lat = (c / COLS - 0.5) * 2.1 * depth;
      const wx = f.x + cam.sinH * depth + cam.cosH * lat;
      const wz = f.z + cam.cosH * depth - cam.sinH * lat;
      const h = terrainHeight(wx, wz);
      pts.push({ wx, wz, h, p: cam.project(wx, wz, Math.max(h, 0)) });
    }
    return pts;
  });
  for (let r = grid.length - 2; r >= 0; r--) {
    const depth = rows[r];
    for (let c = 0; c < COLS; c++) {
      const a = grid[r][c], b = grid[r][c + 1], c2 = grid[r + 1][c + 1], d2 = grid[r + 1][c];
      if (!a.p || !b.p || !c2.p || !d2.p) continue;
      const hAvg = (a.h + b.h + c2.h + d2.h) / 4;
      const slope = Math.abs(b.h - a.h) + Math.abs(d2.h - a.h);
      ctx.fillStyle = groundColor(a.wx, a.wz, hAvg, slope / Math.max(18, depth * 0.12), pal);
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 2;   // stroke seals quad seams
      ctx.beginPath();
      ctx.moveTo(a.p.x, a.p.y); ctx.lineTo(b.p.x, b.p.y);
      ctx.lineTo(c2.p.x, c2.p.y); ctx.lineTo(d2.p.x, d2.p.y);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      if (hAvg < 1.5 && depth < 1500) {                    // sun glitter on the water
        const gl = hash2(Math.floor(a.wx / 70), Math.floor(a.wz / 70) + Math.floor(performance.now() / 900));
        if (gl > 0.86) {
          ctx.fillStyle = "rgba(255,255,255,.5)";
          ctx.fillRect((a.p.x + b.p.x) / 2 - 7, (a.p.y + b.p.y) / 2, 14, 2.4);
        }
      }
    }
    if (depth > 900) {                                     // aerial haze on far rows
      const yTop = grid[r + 1][COLS / 2].p?.y ?? 300, yBot = grid[r][COLS / 2].p?.y ?? 320;
      ctx.fillStyle = pal.haze.replace(/[\d.]+\)$/, `${Math.min(0.5, (depth - 900) / 7000)})`);
      ctx.fillRect(0, Math.min(yTop, yBot) - 2, W, Math.abs(yBot - yTop) + 4);
    }
  }
}

function quad(ctx, pts, fill) {
  if (pts.some(p => !p)) return false;
  ctx.fillStyle = fill; ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath(); ctx.fill(); return true;
}

function drawRunway(ctx, cam, t) {
  const hw = RUNWAY.width / 2, hl = RUNWAY.length / 2, e = RUNWAY.elev + 1.2;
  const P = (x, z) => cam.project(x, z, e);
  if (!quad(ctx, [P(-hw, -hl), P(hw, -hl), P(hw, hl), P(-hw, hl)], "#3d454e")) return;
  quad(ctx, [P(-hw - 7, -hl), P(-hw, -hl), P(-hw, hl), P(-hw - 7, hl)], "#e8e2d2");
  quad(ctx, [P(hw, -hl), P(hw + 7, -hl), P(hw + 7, hl), P(hw, hl)], "#e8e2d2");
  // Threshold piano keys at both ends.
  for (const end of [-hl + 26, hl - 26]) {
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      quad(ctx, [P(i * 6 - 2, end - 16), P(i * 6 + 2, end - 16), P(i * 6 + 2, end + 16), P(i * 6 - 2, end + 16)], "#ffffff");
    }
  }
  // Centreline dashes.
  for (let z = -hl + 70; z < hl - 60; z += 62) {
    quad(ctx, [P(-1.6, z), P(1.6, z), P(1.6, z + 34), P(-1.6, z + 34)], "#ffe9a8");
  }
  // Edge lights, lit and blinking in sequence toward the threshold.
  for (let z = -hl; z <= hl; z += 52) {
    for (const x of [-hw - 4, hw + 4]) {
      const p = P(x, z); if (!p) continue;
      const on = Math.sin(t * 5 - z * 0.02) > 0;
      ctx.fillStyle = on ? "#ffd166" : "#b8862e";
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 1.6, 1.6, 6), 0, 7); ctx.fill();
    }
  }
  // Windsock and the little coral-roofed terminal beside the strip.
  const sock = P(70, -hl + 60);
  if (sock) {
    const s = clamp(sock.scale, 0.1, 1.4);
    ctx.strokeStyle = "#e8e2d2"; ctx.lineWidth = Math.max(1.5, 3 * s);
    ctx.beginPath(); ctx.moveTo(sock.x, sock.y); ctx.lineTo(sock.x, sock.y - 46 * s); ctx.stroke();
    ctx.fillStyle = "#ff6b4a";
    ctx.beginPath(); ctx.moveTo(sock.x, sock.y - 46 * s);
    ctx.lineTo(sock.x + 38 * s, sock.y - 40 * s + Math.sin(t * 6) * 3 * s);
    ctx.lineTo(sock.x, sock.y - 32 * s); ctx.closePath(); ctx.fill();
  }
}

function collectObjects(ctx, f, cam, world) {
  const objs = [];
  const push = (x, z, alt, draw) => {
    const p = cam.project(x, z, alt);
    if (p && p.fwd < 3400 && p.x > -260 && p.x < W + 260) objs.push({ fwd: p.fwd, draw: () => draw(p) });
  };
  for (const b of world.city) push(b.x, b.z, b.base, () => drawBuilding(ctx, cam, b));
  for (const tr of world.trees) push(tr.x, tr.z, tr.base, p => { if (p.fwd < 1900) drawTree(ctx, p, tr); });
  for (const boat of world.boats) push(boat.x, boat.z, 0, p => drawBoat(ctx, p, boat));
  // Lighthouse on Lantern Isle.
  const lh = ISLANDS.find(i => i.kind === "lantern");
  push(lh.x - 260, lh.z + 300, terrainHeight(lh.x - 260, lh.z + 300),
    p => drawLighthouse(ctx, cam, lh.x - 260, lh.z + 300, p));
  for (const c of f.crates) {
    const p = cam.project(c.x, c.z, c.alt);
    if (p) objs.push({ fwd: p.fwd, draw: () => drawCrate(ctx, p) });
  }
  return objs;
}

function drawBuilding(ctx, cam, b) {
  const hw = b.w / 2, hd = b.d / 2;
  const c = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([dx, dz]) => ({
    lo: cam.project(b.x + dx, b.z + dz, b.base),
    hi: cam.project(b.x + dx, b.z + dz, b.base + b.h),
  }));
  if (c.some(p => !p.lo || !p.hi)) return;
  const shade = (hex, k) => {
    const n = parseInt(hex.slice(1), 16);
    const r = clamp(((n >> 16) & 255) * k, 0, 255), g = clamp(((n >> 8) & 255) * k, 0, 255), bl = clamp((n & 255) * k, 0, 255);
    return `rgb(${r|0},${g|0},${bl|0})`;
  };
  for (let i = 0; i < 4; i++) {
    const a = c[i], b2 = c[(i + 1) % 4];
    quad(ctx, [a.lo, b2.lo, b2.hi, a.hi], shade(b.hue, i % 2 ? 0.78 : 0.94));
  }
  quad(ctx, c.map(p => p.hi), b.roof);
  // Lit windows on the tallest towers.
  if (b.h > 70 && c[0].lo.scale > 0.22) {
    ctx.fillStyle = "rgba(255,225,150,.9)";
    const top = c[1].hi, bot = c[1].lo;
    for (let r = 1; r < 6; r++) for (let col = 0; col < 3; col++) {
      if (hash2(b.x + r, b.z + col) < 0.45) continue;
      const x = top.x + (c[2].hi.x - top.x) * (col / 3) + 3;
      const y = top.y + (bot.y - top.y) * (r / 6);
      ctx.fillRect(x, y, 4, 5);
    }
  }
}

function drawTree(ctx, p, tr) {
  const s = clamp(p.scale, 0.05, 2.2) * tr.s;
  if (s < 0.14) return;
  ctx.strokeStyle = "#6b4a2f"; ctx.lineWidth = Math.max(1, 3.4 * s); ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(p.x, p.y);
  ctx.quadraticCurveTo(p.x + 3 * s, p.y - 16 * s, p.x + (tr.palm ? 7 : 0) * s, p.y - 30 * s); ctx.stroke();
  if (tr.palm) {
    ctx.strokeStyle = "#1e9e4f"; ctx.lineWidth = Math.max(1.2, 4.4 * s);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(p.x + 7 * s, p.y - 30 * s);
      ctx.quadraticCurveTo(p.x + 7 * s + Math.cos(a) * 20 * s, p.y - 42 * s,
                           p.x + 7 * s + Math.cos(a) * 30 * s, p.y - 26 * s);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = "#177a3c";
    for (const [dy, w] of [[26, 17], [40, 13], [52, 8]]) {
      ctx.beginPath();
      ctx.moveTo(p.x - w * s, p.y - dy * s); ctx.lineTo(p.x, p.y - (dy + 24) * s);
      ctx.lineTo(p.x + w * s, p.y - dy * s); ctx.closePath(); ctx.fill();
    }
  }
}

function drawBoat(ctx, p, boat) {
  const s = clamp(p.scale, 0.05, 1.6);
  if (s < 0.12) return;
  ctx.fillStyle = "#8a4b32";
  ctx.beginPath();
  ctx.moveTo(p.x - 26 * s, p.y); ctx.lineTo(p.x + 26 * s, p.y);
  ctx.lineTo(p.x + 16 * s, p.y + 9 * s); ctx.lineTo(p.x - 16 * s, p.y + 9 * s);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#5d3a24"; ctx.lineWidth = Math.max(1, 2.6 * s);
  ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 52 * s); ctx.stroke();
  ctx.fillStyle = boat.sail;
  ctx.beginPath();
  ctx.moveTo(p.x + 2 * s, p.y - 50 * s); ctx.lineTo(p.x + 2 * s, p.y - 4 * s);
  ctx.lineTo(p.x + 30 * s, p.y - 4 * s); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.85)";
  ctx.beginPath();
  ctx.moveTo(p.x - 2 * s, p.y - 44 * s); ctx.lineTo(p.x - 2 * s, p.y - 4 * s);
  ctx.lineTo(p.x - 22 * s, p.y - 4 * s); ctx.closePath(); ctx.fill();
}

function drawLighthouse(ctx, cam, x, z, p) {
  const base = terrainHeight(x, z);
  const top = cam.project(x, z, base + 92);
  if (!top) return;
  const wBot = clamp(p.scale * 15, 3, 34), wTop = wBot * 0.62;
  for (let i = 0; i < 4; i++) {
    const y0 = p.y + (top.y - p.y) * (i / 4), y1 = p.y + (top.y - p.y) * ((i + 1) / 4);
    const w0 = wBot + (wTop - wBot) * (i / 4), w1 = wBot + (wTop - wBot) * ((i + 1) / 4);
    ctx.fillStyle = i % 2 ? "#f4f0e6" : "#d64541";
    ctx.beginPath();
    ctx.moveTo(p.x - w0, y0); ctx.lineTo(p.x + w0, y0);
    ctx.lineTo(p.x + w1, y1); ctx.lineTo(p.x - w1, y1);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = "#22303c"; ctx.fillRect(top.x - wTop - 3, top.y - 14, (wTop + 3) * 2, 14);
  const glow = ctx.createRadialGradient(top.x, top.y - 7, 1, top.x, top.y - 7, 46);
  glow.addColorStop(0, "rgba(255,240,170,.95)"); glow.addColorStop(1, "rgba(255,240,170,0)");
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(top.x, top.y - 7, 46, 0, 7); ctx.fill();
}

function drawCrate(ctx, p) {
  const s = clamp(p.scale * 7, 3, 30);
  ctx.fillStyle = "#c98a4b"; ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
  ctx.strokeStyle = "#8a5a2b"; ctx.lineWidth = 2;
  ctx.strokeRect(p.x - s / 2, p.y - s / 2, s, s);
  ctx.beginPath();
  ctx.moveTo(p.x - s / 2, p.y - s / 2); ctx.lineTo(p.x + s / 2, p.y + s / 2);
  ctx.moveTo(p.x + s / 2, p.y - s / 2); ctx.lineTo(p.x - s / 2, p.y + s / 2); ctx.stroke();
  // Parachute canopy.
  ctx.fillStyle = "#ff6b4a";
  ctx.beginPath(); ctx.arc(p.x, p.y - s * 0.9, s * 0.85, Math.PI, 0); ctx.closePath(); ctx.fill();
}

function drawObjectives(ctx, f, cam, t) {
  const mission = MISSIONS[f.mission];
  mission.objectives.forEach((o, i) => {
    if (i < f.obj) return;
    const active = i === f.obj;
    if (o.type === "ring") drawRing(ctx, cam, o, active, t);
    else if (o.type === "drop") drawDropTarget(ctx, cam, o, active, t);
    else if (o.type === "photo") drawPhotoMarker(ctx, cam, o, active, t);
    else if (o.type === "land" && active) drawLandingBeacon(ctx, cam, t);
  });
}

function drawRing(ctx, cam, o, active, t) {
  const c = cam.project(o.x, o.z, o.alt);
  if (!c) return;
  const r = Math.max(9, o.r * c.scale);
  if (c.x < -r || c.x > W + r || c.y < -r || c.y > H + r) return;
  const pulse = active ? 1 + Math.sin(t * 4) * 0.045 : 1;
  ctx.save();
  ctx.translate(c.x, c.y); ctx.scale(pulse, pulse);
  ctx.shadowColor = active ? "#ffd166" : "#2ee6c8";
  ctx.shadowBlur = active ? 26 : 10;
  ctx.strokeStyle = active ? "#ffd166" : "rgba(46,230,200,.75)";
  ctx.lineWidth = clamp(r * 0.13, 3, 17);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = active ? "#fff3cf" : "rgba(220,255,248,.8)";
  ctx.lineWidth = clamp(r * 0.045, 1.4, 6);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke();
  // Chevrons on the ring so it reads as a gate, not a bubble.
  ctx.fillStyle = active ? "#ff8c42" : "rgba(46,230,200,.9)";
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + t * (active ? 0.7 : 0.2);
    const cx = Math.cos(a) * r, cy = Math.sin(a) * r, s = clamp(r * 0.16, 4, 20);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(a + Math.PI / 2);
    ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.8, s * 0.7); ctx.lineTo(-s * 0.8, s * 0.7);
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  ctx.restore();
}

function drawDropTarget(ctx, cam, o, active, t) {
  const ground = Math.max(terrainHeight(o.x, o.z), 0);
  for (const [rr, col] of [[o.r, "#e63946"], [o.r * 0.68, "#ffffff"], [o.r * 0.38, "#e63946"]]) {
    const pts = [];
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      pts.push(cam.project(o.x + Math.cos(a) * rr, o.z + Math.sin(a) * rr, ground + 1.5));
    }
    if (pts.some(p => !p)) continue;
    ctx.strokeStyle = col; ctx.lineWidth = clamp(rr * pts[0].scale * 0.1, 2.5, 13);
    ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.stroke();
  }
  // Beacon column of light so the target is findable from altitude.
  const base = cam.project(o.x, o.z, ground), top = cam.project(o.x, o.z, ground + 260);
  if (base && top && active) {
    const g = ctx.createLinearGradient(0, top.y, 0, base.y);
    g.addColorStop(0, "rgba(255,90,90,0)"); g.addColorStop(1, "rgba(255,90,90,.5)");
    ctx.fillStyle = g;
    const w = clamp(base.scale * 26, 5, 60);
    ctx.fillRect(base.x - w / 2, top.y, w, base.y - top.y);
  }
}

function drawPhotoMarker(ctx, cam, o, active, t) {
  const c = cam.project(o.x, o.z, o.alt);
  if (!c) return;
  const s = clamp(120 * c.scale, 26, 150) * (1 + Math.sin(t * 3) * 0.04);
  ctx.strokeStyle = active ? "#ffd166" : "rgba(255,209,102,.6)";
  ctx.lineWidth = 5; ctx.lineCap = "round";
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    ctx.beginPath();
    ctx.moveTo(c.x + dx * s, c.y + dy * s * 0.72 - dy * s * 0.34);
    ctx.lineTo(c.x + dx * s, c.y + dy * s * 0.72);
    ctx.lineTo(c.x + dx * s - dx * s * 0.34, c.y + dy * s * 0.72);
    ctx.stroke();
  }
  ctx.fillStyle = "#ffd166";
  ctx.beginPath(); ctx.arc(c.x, c.y, 5, 0, 7); ctx.fill();
}

function drawLandingBeacon(ctx, cam, t) {
  // Green approach chevrons floating over the threshold.
  for (let i = 0; i < 4; i++) {
    const z = -RUNWAY.length / 2 - 90 - i * 120;
    const p = cam.project(0, z, RUNWAY.elev + 46 + i * 16);
    if (!p) continue;
    const s = clamp(p.scale * 26, 6, 34) * (1 + Math.sin(t * 4 - i) * 0.12);
    ctx.fillStyle = "rgba(80,255,150,.92)";
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y - s * 0.55); ctx.lineTo(p.x, p.y + s * 0.45); ctx.lineTo(p.x + s, p.y - s * 0.55);
    ctx.lineTo(p.x, p.y - s * 0.05); ctx.closePath(); ctx.fill();
  }
}

function drawClouds(ctx, f, cam, world, t) {
  const list = world.clouds
    .map(c => ({ c, p: cam.project(c.x + t * c.drift, c.z, c.alt) }))
    .filter(o => o.p && o.p.fwd > 650 && o.p.fwd < 4200)
    .sort((a, b) => b.p.fwd - a.p.fwd);
  for (const { c, p } of list) {
    const s = Math.min(230, c.s * p.scale);
    if (s < 8 || p.x < -s * 2 || p.x > W + s * 2 || p.y < 30) continue;
    ctx.fillStyle = "rgba(255,255,255,.82)";
    for (const [dx, dy, r] of [[-0.55, 0.08, 0.42], [-0.18, -0.14, 0.55], [0.24, -0.1, 0.5], [0.6, 0.1, 0.38], [0.02, 0.14, 0.62]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + dx * s, p.y + dy * s * 0.5, r * s, r * s * 0.52, 0, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(170,205,230,.18)";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + s * 0.17, s * 0.72, s * 0.16, 0, 0, 7);
    ctx.fill();
  }
}

function drawPlaneShadow(ctx, f, cam) {
  const ground = Math.max(terrainHeight(f.x, f.z), 0);
  const p = cam.project(f.x + 26, f.z + 40, ground + 1);
  if (!p) return;
  const agl = f.alt - ground;
  const s = clamp(190 * p.scale * (1 - agl / 1400), 8, 230);
  ctx.fillStyle = `rgba(8,30,40,${clamp(0.42 - agl / 1600, 0.05, 0.42)})`;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, s, s * 0.3, -f.bank * 0.5, 0, 7); ctx.fill();
}

// The courier seaplane, chase view from behind-above, wingspan ~46% of frame width.
export function drawPlane(ctx, f, t) {
  const cx = W / 2, cy = 478 - f.pitch * 46 + Math.sin(t * 2.1) * 2.4;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-f.bank * 0.82);
  if (f.shake > 0) ctx.translate((Math.random() - .5) * f.shake * 14, (Math.random() - .5) * f.shake * 10);

  const coral = "#ff5a3c", coralD = "#d63f26", cream = "#fff4e0", teal = "#0e7c86";

  // Wingtip vapour trails in a hard turn.
  if (Math.abs(f.bank) > 0.45 && f.speed > 40) {
    ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 5; ctx.lineCap = "round";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 288, 6);
      ctx.quadraticCurveTo(side * 330, 66, side * 318, 150);
      ctx.stroke();
    }
  }

  // Floats (pontoons) with struts, below the wing line.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = "#7a4a30"; ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(side * 96, 26); ctx.lineTo(side * 112, 92);
    ctx.moveTo(side * 150, 30); ctx.lineTo(side * 126, 92);
    ctx.stroke();
    const fg = ctx.createLinearGradient(0, 84, 0, 118);
    fg.addColorStop(0, "#ffb03a"); fg.addColorStop(1, "#e07b24");
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(side * 74, 104); ctx.quadraticCurveTo(side * 118, 82, side * 168, 96);
    ctx.quadraticCurveTo(side * 176, 112, side * 150, 118);
    ctx.lineTo(side * 92, 118); ctx.quadraticCurveTo(side * 70, 114, side * 74, 104);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.75)";
    ctx.fillRect(side > 0 ? 92 : -158, 96, 66, 5);
  }

  // Main wing: swept, coral tips, cream centre, panel lines and roundels.
  for (const side of [-1, 1]) {
    const wg = ctx.createLinearGradient(side * 40, 0, side * 300, 0);
    wg.addColorStop(0, cream); wg.addColorStop(0.62, "#ffe3c2"); wg.addColorStop(0.8, coral); wg.addColorStop(1, coralD);
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(side * 34, -34);
    ctx.lineTo(side * 292, 2);
    ctx.quadraticCurveTo(side * 306, 8, side * 300, 22);
    ctx.lineTo(side * 286, 34);
    ctx.lineTo(side * 40, 30);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(120,60,30,.45)"; ctx.lineWidth = 2.4; ctx.stroke();
    // Aileron hinge line + panel ribs.
    ctx.strokeStyle = "rgba(140,80,40,.5)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(side * 120, 24); ctx.lineTo(side * 284, 28); ctx.stroke();
    for (const rx of [110, 160, 210]) {
      ctx.beginPath();
      ctx.moveTo(side * rx, -34 + (rx - 34) * 0.14);
      ctx.lineTo(side * rx, 30);
      ctx.stroke();
    }
    // Roundel: teal ring, coral core.
    ctx.fillStyle = teal;
    ctx.beginPath(); ctx.ellipse(side * 196, 4, 27, 15, side * 0.1, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.ellipse(side * 196, 4, 18, 10, side * 0.1, 0, 7); ctx.fill();
    ctx.fillStyle = coral;
    ctx.beginPath(); ctx.ellipse(side * 196, 4, 9, 5.4, side * 0.1, 0, 7); ctx.fill();
    // Navigation light at the tip.
    ctx.fillStyle = side < 0 ? "#ff3b30" : "#30ff88";
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 16;
    ctx.beginPath(); ctx.arc(side * 298, 16, 6, 0, 7); ctx.fill();
    ctx.shadowBlur = 0;
  }
  // Registration on the right wing.
  ctx.fillStyle = "rgba(90,40,20,.8)";
  ctx.font = "bold 21px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.save(); ctx.translate(238, 22); ctx.rotate(0.045); ctx.fillText("CS-07", 0, 0); ctx.restore();

  // Fuselage: tapered body from tail (near, low) to nose (far, high in frame).
  const bg = ctx.createLinearGradient(-52, 0, 52, 0);
  bg.addColorStop(0, "#e8d9bd"); bg.addColorStop(0.32, cream);
  bg.addColorStop(0.55, "#ffffff"); bg.addColorStop(1, "#dcc9a4");
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(-30, 96);
  ctx.quadraticCurveTo(-54, 30, -44, -38);
  ctx.quadraticCurveTo(-38, -96, -17, -128);
  ctx.quadraticCurveTo(0, -140, 17, -128);
  ctx.quadraticCurveTo(38, -96, 44, -38);
  ctx.quadraticCurveTo(54, 30, 30, 96);
  ctx.quadraticCurveTo(0, 112, -30, 96);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(120,80,40,.4)"; ctx.lineWidth = 2.4; ctx.stroke();
  // Coral cheatline along the spine.
  ctx.fillStyle = coral;
  ctx.beginPath();
  ctx.moveTo(-13, 98); ctx.quadraticCurveTo(-17, 0, -10, -122);
  ctx.lineTo(10, -122); ctx.quadraticCurveTo(17, 0, 13, 98);
  ctx.quadraticCurveTo(0, 106, -13, 98); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#ffd166";
  ctx.fillRect(-13, 58, 26, 9);

  // Canopy: glossy teal glass with a sky reflection streak.
  const cg = ctx.createLinearGradient(-30, -118, 30, -40);
  cg.addColorStop(0, "#bdeffb"); cg.addColorStop(0.45, "#2a9db8"); cg.addColorStop(1, "#0d5a74");
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.moveTo(-27, -42);
  ctx.quadraticCurveTo(-30, -104, 0, -122);
  ctx.quadraticCurveTo(30, -104, 27, -42);
  ctx.quadraticCurveTo(0, -30, -27, -42);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(10,60,80,.65)"; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-15, -104); ctx.quadraticCurveTo(-19, -72, -13, -50); ctx.stroke();
  // Pilot silhouette inside the glass.
  ctx.fillStyle = "rgba(16,42,58,.85)";
  ctx.beginPath(); ctx.arc(0, -76, 12, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -52, 16, 11, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "#ffd166"; ctx.fillRect(-12, -84, 24, 6);   // headset band

  // Tailplane and fin, close to camera at the bottom of the fuselage.
  for (const side of [-1, 1]) {
    ctx.fillStyle = coral;
    ctx.beginPath();
    ctx.moveTo(side * 16, 74); ctx.lineTo(side * 128, 96);
    ctx.quadraticCurveTo(side * 136, 104, side * 124, 110);
    ctx.lineTo(side * 20, 102); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(120,40,20,.5)"; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.fillStyle = teal;
  ctx.beginPath();
  ctx.moveTo(-7, 104); ctx.quadraticCurveTo(-9, 38, 0, 22);
  ctx.quadraticCurveTo(9, 38, 7, 104); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#ffd166";
  ctx.beginPath(); ctx.arc(0, 58, 8.5, 0, 7); ctx.fill();
  ctx.fillStyle = coral;
  ctx.beginPath(); ctx.arc(0, 58, 4.5, 0, 7); ctx.fill();

  // Propeller disc at the nose: translucent blur, two blade ghosts, spinner.
  const spin = f.throttle * 40 + (f.onGround ? 2 : 14);
  ctx.fillStyle = "rgba(240,248,255,.20)";
  ctx.beginPath(); ctx.ellipse(0, -132, 96, 30, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, -132, 96, 30, 0, 0, 7); ctx.stroke();
  ctx.strokeStyle = "rgba(60,50,45,.75)"; ctx.lineWidth = 9; ctx.lineCap = "round";
  const ba = t * spin;
  for (const off of [0, Math.PI]) {
    ctx.beginPath();
    ctx.moveTo(Math.cos(ba + off) * 14, -132 + Math.sin(ba + off) * 4.4);
    ctx.lineTo(Math.cos(ba + off) * 90, -132 + Math.sin(ba + off) * 28);
    ctx.stroke();
  }
  ctx.fillStyle = coralD;
  ctx.beginPath(); ctx.ellipse(0, -132, 15, 10, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "#ffd166";
  ctx.beginPath(); ctx.arc(-4, -135, 4, 0, 7); ctx.fill();

  // Exhaust puffs when working hard.
  if (f.throttle > 0.55) {
    ctx.fillStyle = "rgba(255,255,255,.4)";
    for (let i = 0; i < 3; i++) {
      const ph = (t * 3 + i / 3) % 1;
      ctx.beginPath();
      ctx.arc(38 + ph * 26, -96 + ph * 66, 5 + ph * 13, 0, 7); ctx.fill();
    }
  }
  ctx.restore();
}
