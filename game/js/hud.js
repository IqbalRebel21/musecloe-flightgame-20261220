/* SKYPOST HUD: lit instruments, compass, mission card, title and debrief screens. */
(function (SP) {
  "use strict";
  var U = SP.U;
  var INK = "#fff6e0", AMBER = "#ffd977", PANEL = "rgba(13,20,40,0.78)";

  function panel(ctx, x, y, w, h, r, fill) {
    ctx.fillStyle = fill || PANEL;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, r || 14); ctx.fill();
    ctx.strokeStyle = "rgba(255,217,119,0.55)"; ctx.lineWidth = 1.6; ctx.stroke();
  }
  function text(ctx, str, x, y, size, colour, align, weight) {
    ctx.fillStyle = colour || INK;
    ctx.font = (weight || 800) + " " + size + "px Trebuchet MS, sans-serif";
    ctx.textAlign = align || "left";
    ctx.fillText(str, x, y);
  }
  function commas(n) { return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ","); }

  function drawCompass(ctx, state, W) {
    var p = state.plane, w = 372, x = W / 2 - w / 2, y = 14, h = 46;
    panel(ctx, x, y, w, h, 12);
    var names = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x + 4, y + 4, w - 8, h - 8, 9); ctx.clip();
    for (var d = -75; d <= 75; d += 5) {
      var deg = Math.round((p.heading + d) / 5) * 5;
      var offset = ((deg - p.heading + 540) % 360) - 180;
      var tx = W / 2 + offset * 2.9;
      var norm = ((deg % 360) + 360) % 360;
      if (names[norm] !== undefined) {
        text(ctx, names[norm], tx, y + 31, norm % 90 === 0 ? 21 : 15, norm % 90 === 0 ? AMBER : "#cfe3ff", "center", 900);
      } else if (norm % 15 === 0) {
        ctx.fillStyle = "rgba(255,246,224,0.75)";
        ctx.fillRect(tx - 1, y + 12, 2, 12);
      }
    }
    ctx.restore();
    /* Centre caret + digital heading: heading is never a guess. */
    ctx.fillStyle = "#ff9a52";
    ctx.beginPath();
    ctx.moveTo(W / 2 - 8, y + 3); ctx.lineTo(W / 2 + 8, y + 3); ctx.lineTo(W / 2, y + 14);
    ctx.closePath(); ctx.fill();
    panel(ctx, W / 2 + w / 2 + 10, y, 104, h, 12);
    text(ctx, "HDG", W / 2 + w / 2 + 24, y + 20, 12, "#9fb6dd", "left", 800);
    text(ctx, U.pad3(p.heading) + "°", W / 2 + w / 2 + 24, y + 41, 21, AMBER, "left", 900);
  }

  function drawDial(ctx, cx, cy, r, fraction, label, value, unit, danger) {
    var glow = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.35);
    glow.addColorStop(0, "rgba(255,190,90,0.34)"); glow.addColorStop(1, "rgba(255,190,90,0)");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, r * 1.35, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#101a33"; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = danger ? "#ff5a4e" : AMBER; ctx.lineWidth = 3; ctx.stroke();
    for (var i = 0; i <= 10; i++) {
      var a = Math.PI * 0.75 + i * Math.PI * 1.5 / 10;
      var inner = i % 5 === 0 ? r * 0.74 : r * 0.84;
      ctx.strokeStyle = i >= 8 ? "#ff9a52" : "rgba(255,246,224,0.85)";
      ctx.lineWidth = i % 5 === 0 ? 3 : 1.8;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * r * 0.93, cy + Math.sin(a) * r * 0.93);
      ctx.stroke();
    }
    var na = Math.PI * 0.75 + U.clamp(fraction, 0, 1) * Math.PI * 1.5;
    ctx.strokeStyle = "#ff9a52"; ctx.lineWidth = 4.4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(na) * r * 0.80, cy + Math.sin(na) * r * 0.80); ctx.stroke();
    ctx.fillStyle = AMBER; ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, Math.PI * 2); ctx.fill();
    text(ctx, label, cx, cy + r * 0.52, 11.5, "#9fb6dd", "center", 900);
    text(ctx, value, cx, cy + r + 24, 22, danger ? "#ff8a7a" : INK, "center", 900);
    text(ctx, unit, cx, cy + r + 41, 10.5, "#9fb6dd", "center", 800);
  }

  function drawBar(ctx, x, y, w, label, fraction, colour, valueText) {
    text(ctx, label, x, y + 4, 13, "#cfe3ff", "left", 900);
    text(ctx, valueText, x + w, y + 4, 14, INK, "right", 900);
    ctx.fillStyle = "rgba(255,246,224,0.16)";
    ctx.beginPath(); ctx.roundRect(x, y + 10, w, 13, 6); ctx.fill();
    ctx.fillStyle = colour;
    if (fraction > 0.01) {
      ctx.beginPath(); ctx.roundRect(x, y + 10, Math.max(13, w * U.clamp(fraction, 0, 1)), 13, 6); ctx.fill();
    }
    ctx.strokeStyle = "rgba(255,246,224,0.35)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(x, y + 10, w, 13, 6); ctx.stroke();
  }

  function drawMissionCard(ctx, state) {
    var p = state.plane, mission = SP.MISSIONS[p.mission];
    panel(ctx, 18, 16, 316, mission.id === "landing" ? 136 : 104, 14);
    text(ctx, "SORTIE " + (state.sortie) + "  •  MISSION " + (p.mission + 1) + "/3", 36, 42, 12.5, "#9fb6dd", "left", 900);
    text(ctx, mission.name, 36, 70, 25, AMBER, "left", 900);
    text(ctx, mission.brief, 36, 92, 13.5, INK, "left", 700);
    if (mission.id === "landing") {
      drawBar(ctx, 36, 112, 280, "GLIDE PATH", p.glide / 100, state.onPath ? "#4ee88a" : "#ffb15e",
        Math.round(p.glide) + "%" + (state.onPath ? "  ON PATH" : ""));
    } else {
      for (var i = 0; i < mission.need; i++) {
        var px = 46 + i * 34, py = 106;
        ctx.fillStyle = i < p.missionDone ? "#4ee88a" : "rgba(255,246,224,0.18)";
        ctx.beginPath(); ctx.arc(px, py, 10, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = i < p.missionDone ? "#4ee88a" : "rgba(255,217,119,0.7)";
        ctx.lineWidth = 2; ctx.stroke();
        if (i < p.missionDone) text(ctx, "✓", px, py + 5, 13, "#0d2b1a", "center", 900);
      }
      text(ctx, p.missionDone + " / " + mission.need, 46 + mission.need * 34 + 8, 112, 16, INK, "left", 900);
    }
  }

  function drawScoreCard(ctx, state, W) {
    var p = state.plane;
    panel(ctx, W - 334, 16, 316, 104, 14);
    text(ctx, "SCORE", W - 316, 42, 12.5, "#9fb6dd", "left", 900);
    text(ctx, commas(p.score), W - 316, 76, 34, INK, "left", 900);
    text(ctx, p.combo > 1 ? "COMBO ×" + p.combo : "COMBO —", W - 36, 48, 17,
      p.combo > 1 ? "#ff9a52" : "#9fb6dd", "right", 900);
    text(ctx, "Rings " + p.rings + "   Delivered " + p.delivered, W - 36, 76, 14.5, "#cfe3ff", "right", 800);
    text(ctx, "Parcels aboard: " + p.parcels, W - 316, 102, 14.5, AMBER, "left", 800);
    text(ctx, SP.audio.isMuted() ? "M sound off" : "M sound on", W - 36, 102, 12.5, "#9fb6dd", "right", 700);
  }

  function drawInstruments(ctx, state, W, H) {
    var p = state.plane;
    panel(ctx, 18, H - 178, 316, 160, 16);
    drawDial(ctx, 98, H - 112, 47, p.alt / 3500, "ALTITUDE", commas(p.alt), "FEET", p.alt < 650);
    drawDial(ctx, 248, H - 112, 47, p.speed / 200, "AIRSPEED", Math.round(p.speed), "KNOTS", p.stall);
    /* Artificial horizon sliver between the dials. */
    ctx.save();
    ctx.beginPath(); ctx.roundRect(158, H - 146, 32, 58, 8); ctx.clip();
    ctx.translate(174, H - 117); ctx.rotate(-p.bank * 0.5);
    ctx.fillStyle = "#46639e"; ctx.fillRect(-34, -44 - p.pitch * 12, 68, 44);
    ctx.fillStyle = "#8a5a34"; ctx.fillRect(-34, -p.pitch * 12, 68, 44);
    ctx.restore();
    ctx.strokeStyle = "rgba(255,217,119,0.8)"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(158, H - 146, 32, 58, 8); ctx.stroke();
    line2(ctx, 163, H - 117, 185, H - 117, AMBER, 2.6);

    panel(ctx, W - 334, H - 178, 316, 160, 16);
    drawBar(ctx, W - 316, H - 158, 280, "FUEL", p.fuel / 100,
      p.fuel < 22 ? "#ff5a4e" : "#ffb15e", Math.round(p.fuel) + "%");
    drawBar(ctx, W - 316, H - 112, 280, "HULL", p.hull / 100,
      p.hull < 30 ? "#ff5a4e" : "#4ee88a", Math.round(p.hull) + "%");
    drawBar(ctx, W - 316, H - 66, 280, "THROTTLE  (W / S)", p.throttle, "#37c8b4",
      Math.round(p.throttle * 100) + "%");
  }
  function line2(ctx, x1, y1, x2, y2, colour, width) {
    ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }

  function drawWarnings(ctx, state, W) {
    var p = state.plane, warnings = [];
    if (p.stall) warnings.push("STALL — NOSE DOWN, ADD THROTTLE");
    if (p.fuel < 22 && p.fuel > 0) warnings.push("LOW FUEL");
    if (p.hull < 30 && p.hull > 0) warnings.push("HULL CRITICAL");
    if (SP.MISSIONS[p.mission].id === "landing" && !state.onPath && state.mode === "play")
      warnings.push("GLIDE: CENTRE UP • " + commas(state.idealAlt || 1400) + " FT • SLOW DOWN");
    if (!warnings.length) return;
    var label = warnings[0];
    ctx.font = "900 17px Trebuchet MS, sans-serif";
    var w = ctx.measureText(label).width + 44;
    var flash = Math.sin(state.world.time * 7) > -0.25;
    ctx.fillStyle = flash ? "rgba(150,32,26,0.88)" : "rgba(90,20,18,0.88)";
    ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, 72, w, 36, 10); ctx.fill();
    ctx.strokeStyle = "#ffb15e"; ctx.lineWidth = 1.6; ctx.stroke();
    text(ctx, "⚠ " + label, W / 2, 96, 17, "#fff6e0", "center", 900);
  }

  function drawBanner(ctx, state, W) {
    if (!state.banner) return;
    var alpha = U.clamp(state.banner.t, 0, 1);
    ctx.globalAlpha = alpha;
    panel(ctx, W / 2 - 330, 126, 660, state.banner.sub ? 84 : 58, 16);
    text(ctx, state.banner.text, W / 2, 164, 30, AMBER, "center", 900);
    if (state.banner.sub) text(ctx, state.banner.sub, W / 2, 192, 15.5, INK, "center", 700);
    ctx.globalAlpha = 1;
  }

  function drawControlsHint(ctx, state, W, H, top) {
    var label = "← → bank   ↑ ↓ climb / dive   W/S throttle   SHIFT boost   SPACE drop parcel   mouse steers";
    ctx.font = "800 14.5px Trebuchet MS, sans-serif";
    var w = ctx.measureText(label).width + 40;
    var y = top === undefined ? H - 44 : top;
    panel(ctx, W / 2 - w / 2, y, w, 32, 16);
    text(ctx, label, W / 2, y + 21, 14.5, "#e8f0ff", "center", 800);
  }

  function drawTitle(ctx, state, W, H) {
    /* Title rides the sky; the seaplane and archipelago stay in frame. */
    ctx.textAlign = "center";
    ctx.font = "900 86px Trebuchet MS, sans-serif";
    ctx.lineWidth = 10; ctx.strokeStyle = "rgba(13,20,40,0.72)";
    ctx.strokeText("SKYPOST", W / 2, 118);
    var g = ctx.createLinearGradient(0, 44, 0, 122);
    g.addColorStop(0, "#fff6e0"); g.addColorStop(0.62, "#ffd977"); g.addColorStop(1, "#ff9a52");
    ctx.fillStyle = g; ctx.fillText("SKYPOST", W / 2, 118);
    ctx.lineWidth = 5; ctx.strokeStyle = "rgba(13,20,40,0.75)";
    ctx.font = "900 21px Trebuchet MS, sans-serif";
    ctx.strokeText("E M B E R   A R C H I P E L A G O", W / 2, 150);
    text(ctx, "E M B E R   A R C H I P E L A G O", W / 2, 150, 21, "#e8f0ff", "center", 900);
    ctx.font = "700 17px Trebuchet MS, sans-serif";
    ctx.strokeText("One little seaplane. Three sorties before dark. Every parcel home.", W / 2, 180);
    text(ctx, "One little seaplane. Three sorties before dark. Every parcel home.", W / 2, 180, 17, "#fff6e0", "center", 700);
    /* Mission chips. */
    SP.MISSIONS.forEach(function (mission, i) {
      var x = W / 2 - 462 + i * 316, y = H - 188;
      panel(ctx, x, y, 300, 68, 14);
      text(ctx, (i + 1) + "  " + mission.name, x + 150, y + 28, 18.5, AMBER, "center", 900);
      text(ctx, mission.brief, x + 150, y + 52, 13, INK, "center", 700);
    });
    var pulse = 0.75 + 0.25 * Math.sin(state.world.time * 4);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = "#d8544e";
    ctx.beginPath(); ctx.roundRect(W / 2 - 190, H - 64, 380, 48, 24); ctx.fill();
    ctx.strokeStyle = "#ffd977"; ctx.lineWidth = 2.4; ctx.stroke();
    text(ctx, "▶  PRESS ENTER — TAKE OFF", W / 2, H - 33, 20, "#fff6e0", "center", 900);
    ctx.globalAlpha = 1;
    drawControlsHint(ctx, state, W, H, H - 108);
  }

  function gradeFor(state) {
    var p = state.plane;
    if (!state.won) return "—";
    var score = p.score + p.hull * 8 + p.fuel * 5 - p.hits * 220;
    return score > 9500 ? "S" : score > 7800 ? "A" : score > 6000 ? "B" : "C";
  }

  function drawDebrief(ctx, state, W, H) {
    var p = state.plane;
    ctx.fillStyle = "rgba(8,12,28,0.45)"; ctx.fillRect(0, 0, W, H);
    panel(ctx, W / 2 - 300, 92, 600, 500, 22, "rgba(13,20,40,0.95)");
    text(ctx, state.won ? "SORTIE COMPLETE" : "SORTIE LOST", W / 2, 152, 40,
      state.won ? AMBER : "#ff8a7a", "center", 900);
    text(ctx, state.endReason || "", W / 2, 184, 16, INK, "center", 700);
    /* Grade medallion. */
    ctx.fillStyle = state.won ? "#ffd977" : "#5a6486";
    ctx.beginPath(); ctx.arc(W / 2, 258, 46, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#fff6e0"; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, gradeFor(state), W / 2, 278, 54, "#33240a", "center", 900);
    var rows = [
      ["Final score", commas(p.score)],
      ["Rings threaded", p.rings],
      ["Parcels delivered", p.delivered],
      ["Best combo", "×" + p.bestCombo],
      ["Hull remaining", Math.round(p.hull) + "%"],
      ["Fuel remaining", Math.round(p.fuel) + "%"]
    ];
    rows.forEach(function (row, i) {
      var y = 344 + i * 34;
      text(ctx, row[0], W / 2 - 220, y, 17, "#cfe3ff", "left", 700);
      text(ctx, String(row[1]), W / 2 + 220, y, 19, INK, "right", 900);
      if (i < rows.length - 1) line2(ctx, W / 2 - 220, y + 11, W / 2 + 220, y + 11, "rgba(255,246,224,0.16)", 1.4);
    });
    ctx.fillStyle = "#d8544e";
    ctx.beginPath(); ctx.roundRect(W / 2 - 190, H - 108, 380, 48, 24); ctx.fill();
    ctx.strokeStyle = "#ffd977"; ctx.lineWidth = 2.4; ctx.stroke();
    text(ctx, "ENTER — FLY SORTIE " + (state.sortie + (state.won ? 1 : 0)), W / 2, H - 77, 19, "#fff6e0", "center", 900);
  }

  function drawHud(ctx, state, W, H) {
    if (state.mode === "title") { drawTitle(ctx, state, W, H); return; }
    drawCompass(ctx, state, W);
    drawMissionCard(ctx, state);
    drawScoreCard(ctx, state, W);
    drawInstruments(ctx, state, W, H);
    if (state.mode === "play") {
      drawWarnings(ctx, state, W);
      drawBanner(ctx, state, W);
      if (state.elapsed < 14) drawControlsHint(ctx, state, W, H);
      if (state.paused) {
        ctx.fillStyle = "rgba(8,12,28,0.5)"; ctx.fillRect(0, 0, W, H);
        panel(ctx, W / 2 - 210, H / 2 - 64, 420, 128, 18);
        text(ctx, "PAUSED", W / 2, H / 2 - 8, 38, AMBER, "center", 900);
        text(ctx, "P to resume • M sound", W / 2, H / 2 + 30, 16, INK, "center", 700);
      }
    }
    if (state.mode === "end") drawDebrief(ctx, state, W, H);
  }

  SP.hud = { drawHud: drawHud };
})(window.SKYPOST);
