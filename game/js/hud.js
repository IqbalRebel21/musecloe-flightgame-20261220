// hud.js — lit instruments: compass strip, speed and altitude tapes, artificial
// horizon, fuel and hull bars, mission card, target marker. Panels hug the edges.
import { MISSIONS, currentObjective, clamp, finishScore } from "./flight.js";
import { W, H } from "./render.js";

const PANEL = "rgba(8,26,36,.78)", EDGE = "rgba(120,220,240,.5)";
const AMBER = "#ffd166", GREEN = "#5dff9d", CYAN = "#7fe7ff", WHITE = "#f4fbff";

function panel(ctx, x, y, w, h, r = 12) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = EDGE; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); ctx.stroke();
}
function text(ctx, s, x, y, size, color = WHITE, align = "left", weight = "bold") {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px 'Trebuchet MS', 'Segoe UI', sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = "middle";
  ctx.fillText(s, x, y);
}

export function drawHud(ctx, f, cam, t) {
  const knots = Math.round(f.speed * 1.944);
  const feet = Math.round(f.alt * 3.281);
  const headingDeg = ((Math.round(f.heading * 180 / Math.PI) % 360) + 360) % 360;
  drawCompass(ctx, headingDeg);
  drawTape(ctx, 18, 196, "SPEED", knots, "kt", 0, 180, GREEN, f.stall,
    `THR ${Math.round(f.throttle * 100)}%`);
  drawTape(ctx, W - 104, 196, "ALTITUDE", feet, "ft", 0, 3200, CYAN, false,
    `V/S ${f.vspeed >= 0 ? "+" : ""}${Math.round(f.vspeed * 197)}`);
  drawMissionCard(ctx, f);
  drawScoreCard(ctx, f);
  drawGauges(ctx, f);
  drawHorizonBall(ctx, f);
  drawReticle(ctx, f);
  drawTargetMarker(ctx, f, cam, t);
  if (f.messageT > 0 && f.message) {
    const w = Math.min(880, 40 + f.message.length * 10.5);
    panel(ctx, W / 2 - w / 2, 118, w, 44, 22);
    text(ctx, f.message, W / 2, 141, 21, AMBER, "center");
  }
  if (f.stall) {
    if (Math.sin(t * 9) > -0.2) text(ctx, "⚠ STALL — nose down, add throttle", W / 2, 196, 27, "#ff5a4a", "center");
  } else if (f.fuel < 18 && f.fuel > 0) {
    text(ctx, "⚠ LOW FUEL — head for Home Cay", W / 2, 196, 24, AMBER, "center");
  } else if (f.fuel <= 0) {
    text(ctx, "⚠ TANKS DRY — glide her in!", W / 2, 196, 24, "#ff5a4a", "center");
  }
}

function drawCompass(ctx, headingDeg) {
  const w = 470, x = W / 2 - w / 2, y = 14;
  panel(ctx, x, y, w, 52);
  const names = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 4, w - 8, 44, 9); ctx.clip();
  for (let deg = 0; deg < 360; deg += 5) {
    let d = deg - headingDeg;
    if (d > 180) d -= 360; if (d < -180) d += 360;
    if (Math.abs(d) > 75) continue;
    const px = W / 2 + d * 3.1;
    if (deg % 45 === 0) {
      if (Math.abs(d) < 69) text(ctx, names[deg], px, y + 20, 21, deg === 0 ? "#ff8c6a" : WHITE, "center");
      ctx.fillStyle = AMBER; ctx.fillRect(px - 1.5, y + 34, 3, 12);
    } else if (deg % 30 === 0) {
      text(ctx, String(deg / 10).padStart(2, "0"), px, y + 19, 15, CYAN, "center");
      ctx.fillStyle = "rgba(255,255,255,.7)"; ctx.fillRect(px - 1, y + 36, 2, 9);
    } else {
      ctx.fillStyle = "rgba(255,255,255,.45)"; ctx.fillRect(px - 1, y + 40, 2, 6);
    }
  }
  ctx.restore();
  // Fixed lubber line + digital heading readout.
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 9, y + 2); ctx.lineTo(W / 2 + 9, y + 2); ctx.lineTo(W / 2, y + 15);
  ctx.closePath(); ctx.fill();
  panel(ctx, W / 2 - 44, y + 54, 88, 34, 8);
  text(ctx, `${String(headingDeg).padStart(3, "0")}°`, W / 2, y + 72, 23, AMBER, "center");
}

function drawTape(ctx, x, y, label, value, unit, min, max, color, alarm, footer) {
  const w = 86, h = 318;
  panel(ctx, x, y, w, h);
  text(ctx, label, x + w / 2, y + 24, label.length > 5 ? 15 : 17, CYAN, "center");
  const span = (max - min) / 3.6;                       // visible window of the tape
  const cy = y + h / 2 + 14;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 5, y + 44, w - 10, h - 108, 8); ctx.clip();
  const step = max > 1000 ? 200 : 20;
  const first = Math.floor((value - span / 2) / step) * step;
  for (let v = first; v < value + span / 2 + step; v += step) {
    if (v < min || v > max) continue;
    const py = cy - ((v - value) / span) * (h - 118);
    if (py < y + 52 || py > y + h - 70 || Math.abs(py - cy) < 38) continue;
    ctx.fillStyle = "rgba(255,255,255,.65)";
    ctx.fillRect(x + 10, py - 1, 16, 2);
    ctx.fillRect(x + w - 26, py - 1, 16, 2);
    text(ctx, String(v), x + w / 2, py, 16, "rgba(230,248,255,.92)", "center");
  }
  ctx.restore();
  // Digital readout box pinned at tape centre.
  ctx.fillStyle = alarm ? "#7a1d14" : "#0a2e3d";
  ctx.strokeStyle = alarm ? "#ff5a4a" : color; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x + 6, cy - 24, w - 12, 48, 9); ctx.fill(); ctx.stroke();
  text(ctx, String(value), x + w / 2, cy - 4, value > 999 ? 26 : 31, alarm ? "#ffb0a0" : color, "center");
  text(ctx, unit, x + w / 2, cy + 15, 14, "rgba(220,245,255,.8)", "center");
  text(ctx, footer, x + w / 2, y + h - 20, 14.5, AMBER, "center");
}

function drawMissionCard(ctx, f) {
  const m = MISSIONS[f.mission], o = currentObjective(f);
  panel(ctx, 18, 14, 352, 118);
  text(ctx, `✈ SORTIE ${f.mission + 1}/6 · ${m.name.toUpperCase()}`, 36, 40, 19, AMBER);
  if (o) {
    text(ctx, `▸ ${o.label}`, 36, 72, 21, WHITE);
    const d = o.type === "land" ? Math.hypot(f.x, f.z)
      : Math.hypot(f.x - o.x, f.z - o.z);
    text(ctx, `${(d / 1000).toFixed(2)} km · objective ${Math.min(f.obj + 1, m.objectives.length)}/${m.objectives.length}`,
      36, 102, 17, CYAN);
  } else text(ctx, "▸ Sortie complete!", 36, 72, 21, GREEN);
  // Objective pips, bottom-right of the card clear of the title text.
  m.objectives.forEach((_, i) => {
    ctx.fillStyle = i < f.obj ? GREEN : i === f.obj ? AMBER : "rgba(255,255,255,.3)";
    ctx.beginPath(); ctx.arc(338 - (m.objectives.length - 1 - i) * 20, 104, 6.5, 0, 7); ctx.fill();
  });
}

function drawScoreCard(ctx, f) {
  panel(ctx, W - 262, 14, 244, 118);
  text(ctx, "SCORE", W - 240, 40, 16, CYAN);
  text(ctx, f.score.toLocaleString("en-US"), W - 40, 42, 32, WHITE, "right");
  const mm = String(Math.floor(f.time / 60)).padStart(2, "0");
  const ss = String(Math.floor(f.time % 60)).padStart(2, "0");
  text(ctx, "TIME", W - 240, 80, 16, CYAN);
  text(ctx, `${mm}:${ss}`, W - 40, 80, 25, AMBER, "right");
  text(ctx, f.cargo ? "📦 crate aboard · SPACE" : "📦 crate away", W - 240, 110, 16,
    f.cargo ? GREEN : "rgba(220,240,250,.65)");
}

function drawGauges(ctx, f) {
  const x = 18, y = H - 118, w = 330;
  panel(ctx, x, y, w, 100);
  bar(ctx, x + 18, y + 30, w - 36, "FUEL", f.fuel / 100, f.fuel < 18 ? "#ff5a4a" : "#ffb03a",
    `${Math.round(f.fuel)}%`);
  bar(ctx, x + 18, y + 72, w - 36, "HULL", (100 - f.damage) / 100, f.damage > 60 ? "#ff5a4a" : GREEN,
    `${Math.round(100 - f.damage)}%`);
  // Throttle lever readout beside the bars.
  text(ctx, `THR ${Math.round(f.throttle * 100)}%`, x + w - 18, y + 30 - 22, 15, CYAN, "right");
}
function bar(ctx, x, y, w, label, frac, color, value) {
  text(ctx, label, x, y, 16, CYAN);
  text(ctx, value, x + w, y, 17, WHITE, "right");
  ctx.fillStyle = "rgba(255,255,255,.16)";
  ctx.beginPath(); ctx.roundRect(x, y + 12, w, 13, 6); ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) { ctx.beginPath(); ctx.roundRect(x, y + 12, Math.max(13, w * clamp(frac, 0, 1)), 13, 6); ctx.fill(); }
  ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x + w * i / 4, y + 12); ctx.lineTo(x + w * i / 4, y + 25); ctx.stroke(); }
}

function drawHorizonBall(ctx, f) {
  const cx = W - 92, cy = H - 92, r = 62;
  panel(ctx, cx - r - 12, cy - r - 12, (r + 12) * 2, (r + 12) * 2, 16);
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-f.bank);
  const off = f.pitch * 90;
  ctx.fillStyle = "#2a9dd8"; ctx.fillRect(-r - 20, -r - 30 + off, (r + 20) * 2, r + 30);
  ctx.fillStyle = "#8a5a33"; ctx.fillRect(-r - 20, off, (r + 20) * 2, r + 30);
  ctx.fillStyle = "#fff"; ctx.fillRect(-r - 20, off - 2, (r + 20) * 2, 4);
  ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 2;
  for (const dy of [-36, -18, 18, 36]) {
    ctx.beginPath(); ctx.moveTo(-22, off + dy); ctx.lineTo(22, off + dy); ctx.stroke();
  }
  ctx.restore();
  // Fixed aircraft symbol over the ball.
  ctx.strokeStyle = AMBER; ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - 42, cy); ctx.lineTo(cx - 14, cy); ctx.lineTo(cx, cy + 9);
  ctx.lineTo(cx + 14, cy); ctx.lineTo(cx + 42, cy); ctx.stroke();
  ctx.fillStyle = AMBER; ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, 7); ctx.fill();
}

function drawReticle(ctx, f) {
  const cx = W / 2, cy = 330 - f.pitch * 40;
  ctx.strokeStyle = "rgba(125,255,190,.9)"; ctx.lineWidth = 2.6; ctx.lineCap = "round";
  ctx.beginPath(); ctx.arc(cx, cy, 17, 0, 7); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 38, cy); ctx.lineTo(cx - 23, cy);
  ctx.moveTo(cx + 23, cy); ctx.lineTo(cx + 38, cy);
  ctx.moveTo(cx, cy - 34); ctx.lineTo(cx, cy - 23);
  ctx.stroke();
  ctx.fillStyle = "rgba(125,255,190,.95)";
  ctx.beginPath(); ctx.arc(cx, cy, 3, 0, 7); ctx.fill();
  // Flight-path ladder ticks either side.
  ctx.strokeStyle = "rgba(125,255,190,.55)"; ctx.lineWidth = 2.2;
  for (const dy of [-56, 56]) {
    ctx.beginPath();
    ctx.moveTo(cx - 58, cy + dy); ctx.lineTo(cx - 34, cy + dy);
    ctx.moveTo(cx + 34, cy + dy); ctx.lineTo(cx + 58, cy + dy);
    ctx.stroke();
  }
}

function drawTargetMarker(ctx, f, cam, t) {
  const o = currentObjective(f);
  if (!o) return;
  const tx = o.type === "land" ? 0 : o.x, tz = o.type === "land" ? -160 : o.z;
  const talt = o.type === "ring" || o.type === "photo" ? o.alt : 60;
  const p = cam.project(tx, tz, talt);
  const d = Math.hypot(f.x - tx, f.z - tz);
  let mx, my, off = false;
  if (p && p.x > 70 && p.x < W - 70 && p.y > 90 && p.y < H - 90) { mx = p.x; my = p.y - 74; }
  else {
    // Clamp an arrow to the screen edge pointing at the objective.
    const bearing = Math.atan2(tx - f.x, tz - f.z) - f.heading;
    mx = clamp(W / 2 + Math.sin(bearing) * 520, 86, W - 86);
    my = clamp(330 - Math.cos(bearing) * 210, 108, H - 120);
    off = true;
    ctx.save(); ctx.translate(mx, my); ctx.rotate(bearing);
    ctx.fillStyle = AMBER;
    ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(15, 8); ctx.lineTo(0, -2); ctx.lineTo(-15, 8);
    ctx.closePath(); ctx.fill(); ctx.restore();
    my += 34;
  }
  if (!off) {
    ctx.fillStyle = AMBER;
    const bob = Math.sin(t * 4) * 4;
    ctx.beginPath();
    ctx.moveTo(mx - 13, my - 16 + bob); ctx.lineTo(mx + 13, my - 16 + bob); ctx.lineTo(mx, my + 2 + bob);
    ctx.closePath(); ctx.fill();
  }
  const label = `${o.label.split("·")[0].trim()} · ${(d / 1000).toFixed(2)} km`;
  const w = 34 + label.length * 9.6;
  panel(ctx, mx - w / 2, my + 8, w, 36, 18);
  text(ctx, label, mx, my + 27, 17.5, AMBER, "center");
}

// ---- Screens -----------------------------------------------------------------

export function drawTitle(ctx, f, selected, best) {
  // Dim the live scene just enough for the title block; the plane stays the hero.
  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, "rgba(4,24,36,.72)"); g.addColorStop(0.52, "rgba(4,24,36,.38)");
  g.addColorStop(1, "rgba(4,24,36,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  text(ctx, "CORAL SKIES", 56, 104, 84, WHITE);
  text(ctx, "I S L A N D   C O U R I E R", 60, 158, 30, AMBER);
  text(ctx, "Six sorties over one bright archipelago: rings, crate drops,", 60, 202, 20, "rgba(230,248,255,.94)", "left", "normal");
  text(ctx, "a volcano photo pass, dusk lanterns and storm gates.", 60, 230, 20, "rgba(230,248,255,.94)", "left", "normal");
  // Sortie list, selected row lit.
  MISSIONS.forEach((m, i) => {
    const y = 282 + i * 47;
    if (i === selected) {
      ctx.fillStyle = "rgba(255,176,58,.92)";
      ctx.beginPath(); ctx.roundRect(48, y - 21, 470, 42, 11); ctx.fill();
    } else {
      ctx.fillStyle = "rgba(8,30,44,.62)";
      ctx.beginPath(); ctx.roundRect(48, y - 21, 470, 42, 11); ctx.fill();
    }
    text(ctx, `${i + 1}. ${m.name}`, 68, y, 22, i === selected ? "#20303c" : WHITE);
    text(ctx, `${m.objectives.length} objectives`, 498, y, 16,
      i === selected ? "#5a4020" : CYAN, "right");
  });
  text(ctx, "↑ ↓ choose sortie · ENTER take off", 60, 592, 22, AMBER);
  text(ctx, "Mouse or WASD / arrows steer · Shift / Ctrl throttle · SPACE drop crate · P pause · M mute",
    60, 628, 17.5, "rgba(230,248,255,.9)", "left", "normal");
  if (best > 0) text(ctx, `Best round so far: ${best.toLocaleString("en-US")} pts`, 60, 662, 18, GREEN);
}

export function drawBriefing(ctx, f) {
  const m = MISSIONS[f.mission];
  panel(ctx, W / 2 - 430, H - 196, 860, 118, 18);
  text(ctx, `SORTIE ${f.mission + 1} — ${m.name.toUpperCase()}`, W / 2, H - 158, 27, AMBER, "center");
  text(ctx, m.brief, W / 2, H - 118, 20, WHITE, "center", "normal");
  text(ctx, "Throttle up with SHIFT and climb away — mouse or arrows steer.", W / 2, H - 86, 18, CYAN, "center", "normal");
}

export function drawEnd(ctx, f, kind) {
  ctx.fillStyle = "rgba(4,20,32,.58)"; ctx.fillRect(0, 0, W, H);
  const m = MISSIONS[f.mission];
  const titles = { complete: "SORTIE COMPLETE ✈", crashed: "DOWN IN THE DRINK", landed: "GREASED IT!" };
  text(ctx, titles[kind] || titles.complete, W / 2, 168, 58,
    kind === "crashed" ? "#ff8c6a" : AMBER, "center");
  text(ctx, kind === "crashed"
    ? "The archipelago keeps the crate. The seaplane, mostly, floats."
    : `${m.name} delivered — every island on the round got its post.`,
    W / 2, 218, 21, WHITE, "center", "normal");
  const s = finishScore(f);
  const rows = [
    ["Objectives", f.score], ["Fuel remaining bonus", s.fuelBonus],
    ["Hull intact bonus", s.hullBonus], ["Swift round bonus", s.timeBonus],
  ];
  panel(ctx, W / 2 - 300, 256, 600, 252, 18);
  rows.forEach(([label, v], i) => {
    text(ctx, label, W / 2 - 262, 300 + i * 44, 21, "rgba(230,248,255,.92)", "left", "normal");
    text(ctx, v.toLocaleString("en-US"), W / 2 + 262, 300 + i * 44, 23, WHITE, "right");
  });
  ctx.strokeStyle = EDGE; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(W / 2 - 262, 462); ctx.lineTo(W / 2 + 262, 462); ctx.stroke();
  text(ctx, "TOTAL", W / 2 - 262, 490, 24, AMBER);
  text(ctx, (kind === "crashed" ? f.score : s.total).toLocaleString("en-US"),
    W / 2 + 262, 490, 34, AMBER, "right");
  text(ctx, f.mission < MISSIONS.length - 1 && kind !== "crashed"
    ? "ENTER next sortie · R fly it again · ESC title"
    : "ENTER / R fly again · ESC title", W / 2, 566, 22, GREEN, "center");
}

export function drawPaused(ctx) {
  ctx.fillStyle = "rgba(4,20,32,.5)"; ctx.fillRect(0, 0, W, H);
  text(ctx, "PAUSED", W / 2, 300, 56, WHITE, "center");
  text(ctx, "P resume · R restart sortie · ESC title", W / 2, 356, 22, AMBER, "center");
  text(ctx, "Mouse / WASD steer · Shift / Ctrl throttle · SPACE drop · M mute", W / 2, 398, 19, CYAN, "center", "normal");
}

export function drawPopups(ctx, popups) {
  for (const p of popups) {
    const a = clamp(1 - p.age / 1.6, 0, 1);
    ctx.globalAlpha = a;
    text(ctx, p.text, W / 2, 258 - p.age * 56, 40, AMBER, "center");
    ctx.globalAlpha = 1;
  }
}
