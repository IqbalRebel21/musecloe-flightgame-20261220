/* SKYPOST render: ember-dusk archipelago, chase-view seaplane, rings, pads, storms. */
(function (SP) {
  "use strict";
  var U = SP.U;

  function ell(ctx, x, y, rx, ry, colour) {
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2); ctx.fill();
  }
  function poly(ctx, pts, colour) {
    ctx.fillStyle = colour; ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath(); ctx.fill();
  }
  function line(ctx, x1, y1, x2, y2, colour, width) {
    ctx.strokeStyle = colour; ctx.lineWidth = width || 2; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }

  function biomeOf(state) { return state.world.biome || "dusk"; }

  function drawSky(ctx, state, W, H) {
    var storm = SP.MISSIONS[state.plane.mission].id === "landing" ? 1 : 0;
    var biome = biomeOf(state);
    var g = ctx.createLinearGradient(0, 0, 0, H * 0.46);
    if (biome === "day") { g.addColorStop(0, "#1d7fd6"); g.addColorStop(0.45, "#4fc3e8"); g.addColorStop(0.8, "#a8ecdf"); g.addColorStop(1, "#eaffd9"); }
    else if (biome === "dawn") { g.addColorStop(0, "#123a5e"); g.addColorStop(0.45, "#1f7a8c"); g.addColorStop(0.78, "#7fd1ae"); g.addColorStop(1, "#ffe9a8"); }
    else if (storm) { g.addColorStop(0, "#141c38"); g.addColorStop(0.55, "#33406e"); g.addColorStop(0.86, "#8a5f74"); g.addColorStop(1, "#d98a6a"); }
    else { g.addColorStop(0, "#1c2a57"); g.addColorStop(0.42, "#46639e"); g.addColorStop(0.74, "#d97e8c"); g.addColorStop(1, "#ffc46b"); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H * 0.46 + 2);
    /* Early stars up top (never in daylight). */
    var rand = U.rng(4242);
    if (biome === "day") rand = function () { return 2; };
    ctx.fillStyle = "rgba(255,246,220,0.85)";
    for (var i = 0; i < 90; i++) {
      var sx = rand() * W, sy = rand() * H * 0.24, r = rand() * 1.5 + 0.4;
      ctx.globalAlpha = 0.25 + rand() * 0.65 * (1 - sy / (H * 0.3));
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    /* Low ember sun, left of the flight path, with a halo. */
    var sunX = W * (biome === "day" ? 0.78 : 0.30) - state.plane.x * 26;
    var sunY = H * (biome === "day" ? 0.16 : biome === "dawn" ? 0.30 : 0.375);
    var halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 240);
    halo.addColorStop(0, "rgba(255,214,140,0.85)");
    halo.addColorStop(0.35, "rgba(255,160,110,0.34)");
    halo.addColorStop(1, "rgba(255,150,110,0)");
    ctx.fillStyle = halo; ctx.fillRect(sunX - 250, sunY - 250, 500, 500);
    ell(ctx, sunX, sunY, 46, 46, "#ffe3a3");
    ell(ctx, sunX, sunY, 38, 38, "#fff3cf");
    /* High cloud bands catching the light: puffy clusters, never flat discs. */
    for (var b = 0; b < 7; b++) {
      var bx = ((b * 263 + state.world.time * (3 + b)) % (W + 420)) - 210;
      var by = 52 + b * 34 + Math.sin(b * 2.1) * 10;
      var bw = 74 + b * 11;
      ctx.globalAlpha = 0.42;
      ell(ctx, bx, by, bw, bw * 0.20, b % 2 ? "#f2a58e" : "#8fa3d9");
      ell(ctx, bx - bw * 0.42, by + bw * 0.07, bw * 0.55, bw * 0.15, b % 2 ? "#f2a58e" : "#8fa3d9");
      ell(ctx, bx + bw * 0.40, by + bw * 0.06, bw * 0.58, bw * 0.16, "#ffd9a8");
      ell(ctx, bx + bw * 0.05, by - bw * 0.11, bw * 0.52, bw * 0.17, "#fff1dc");
      ctx.globalAlpha = 1;
    }
  }

  function drawBackdropIslands(ctx, state, W, H) {
    var horizon = H * 0.435, t = state.world.time;
    SP.BACKDROP.forEach(function (isle, idx) {
      var cx = isle.x * W - state.plane.x * (14 + idx * 7);
      var w = isle.w * W, h = isle.h * H;
      var biome = biomeOf(state);
      var tones = biome === "day" ? ["#1e7a5a", "#2b9a68", "#57b877"]
        : biome === "dawn" ? ["#175263", "#1f6f6a", "#2f8f74"]
        : ["#3d4a7d", "#4c5a8c", "#5d6a9c"];
      var tone = tones[isle.tone];
      poly(ctx, [[cx - w / 2, horizon + 4], [cx - w * 0.28, horizon - h * 0.55],
        [cx - w * 0.08, horizon - h], [cx + w * 0.14, horizon - h * 0.82],
        [cx + w * 0.34, horizon - h * 0.42], [cx + w / 2, horizon + 4]], tone);
      poly(ctx, [[cx - w * 0.08, horizon - h], [cx + w * 0.14, horizon - h * 0.82],
        [cx + w * 0.20, horizon - h * 0.55], [cx - w * 0.02, horizon - h * 0.62]], "rgba(255,190,150,0.35)");
      if (isle.volcano) {
        ell(ctx, cx - w * 0.02, horizon - h * 0.97, 9, 4, "#ff9a52");
        for (var s = 0; s < 4; s++) {
          ctx.globalAlpha = 0.20 - s * 0.04;
          ell(ctx, cx - w * 0.02 + s * 10 + Math.sin(t * 0.7 + s) * 4, horizon - h - 10 - s * 12, 9 + s * 5, 6 + s * 2.6, "#e8d9e2");
        }
        ctx.globalAlpha = 1;
      }
    });
    /* A far lighthouse winking on the right headland. */
    var lx = W * 0.865 - state.plane.x * 30, ly = horizon - H * 0.115;
    ctx.fillStyle = "#f4ead8"; ctx.fillRect(lx - 4, ly, 8, 30);
    ctx.fillStyle = "#d8544e"; ctx.fillRect(lx - 4, ly + 8, 8, 6); ctx.fillRect(lx - 5, ly - 6, 10, 7);
    var beam = 0.35 + 0.65 * Math.pow(Math.max(0, Math.sin(t * 0.9)), 3);
    var bg = ctx.createLinearGradient(lx, ly, lx - 190, ly + 26);
    bg.addColorStop(0, "rgba(255,240,190," + (0.5 * beam) + ")");
    bg.addColorStop(1, "rgba(255,240,190,0)");
    ctx.fillStyle = bg;
    poly(ctx, [[lx, ly - 3], [lx - 200, ly + 8], [lx - 200, ly + 42], [lx, ly + 4]], bg);
  }

  function drawSea(ctx, state, W, H) {
    var horizon = H * 0.435;
    var biome = biomeOf(state);
    var g = ctx.createLinearGradient(0, horizon, 0, H);
    if (biome === "day") {
      g.addColorStop(0, "#b8f2dc"); g.addColorStop(0.12, "#35c4b5");
      g.addColorStop(0.45, "#1198b8"); g.addColorStop(1, "#076b96");
    } else if (biome === "dawn") {
      g.addColorStop(0, "#ffe9a8"); g.addColorStop(0.12, "#3fae9c");
      g.addColorStop(0.45, "#14707e"); g.addColorStop(1, "#0a4058");
    } else {
      g.addColorStop(0, "#e8956d"); g.addColorStop(0.10, "#4e8fa8");
      g.addColorStop(0.42, "#1f6f8b"); g.addColorStop(1, "#0d3d5c");
    }
    ctx.fillStyle = g; ctx.fillRect(0, horizon, W, H - horizon);
    /* Sun glitter path. */
    var sunX = W * 0.30 - state.plane.x * 26, rand = U.rng(777);
    for (var i = 0; i < 130; i++) {
      var depth = Math.pow(rand(), 1.6);
      var y = horizon + 6 + depth * (H - horizon - 16);
      var spread = 26 + depth * 210;
      var x = sunX + (rand() * 2 - 1) * spread + Math.sin(state.world.time * 2 + i) * 5;
      ctx.globalAlpha = 0.14 + rand() * 0.5;
      ctx.fillStyle = rand() < 0.6 ? "#ffd98f" : "#fff3cf";
      ctx.fillRect(x, y, 8 + depth * 42 * rand(), 1.6 + depth * 2.4);
    }
    ctx.globalAlpha = 1;
    /* Rolling wave chevrons streaming past, faster with speed. */
    ctx.strokeStyle = "rgba(210,240,250,0.30)"; ctx.lineWidth = 2;
    for (var r = 0; r < 9; r++) {
      var phase = (state.world.time * (0.14 + state.plane.speed / 900) + r / 9) % 1;
      var wy = horizon + Math.pow(phase, 1.8) * (H - horizon);
      var amp = 3 + phase * 13, wl = 46 + phase * 130;
      ctx.globalAlpha = 0.10 + phase * 0.34;
      ctx.beginPath();
      for (var x2 = -wl; x2 < W + wl; x2 += wl) {
        ctx.moveTo(x2 + (r % 2) * wl * 0.5 - state.plane.x * 60 * phase, wy);
        ctx.quadraticCurveTo(x2 + wl * 0.5 + (r % 2) * wl * 0.5 - state.plane.x * 60 * phase, wy - amp,
          x2 + wl + (r % 2) * wl * 0.5 - state.plane.x * 60 * phase, wy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    /* Reef shallows: pale turquoise blobs. */
    var reef = U.rng(99);
    for (var q = 0; q < 12; q++) {
      var rx = reef() * W, ry = horizon + 30 + Math.pow(reef(), 1.4) * (H - horizon - 60);
      ctx.globalAlpha = 0.075;
      ell(ctx, rx, ry, 44 + reef() * 84, 6 + reef() * 11, "#7fe3d4");
    }
    ctx.globalAlpha = 1;
    /* Fishing fleet: hulls, sails and wakes so the sea reads inhabited. */
    var fleet = U.rng(20261221);
    for (var b = 0; b < 9; b++) {
      var depthB = 0.12 + fleet() * 0.8;
      var bx = ((fleet() * W + state.world.time * (4 + depthB * 14)) % (W + 160)) - 80;
      var by = horizon + 26 + depthB * (H - horizon - 90);
      var bs = 0.35 + depthB * 1.15;
      ctx.globalAlpha = 0.55 + depthB * 0.45;
      poly(ctx, [[bx - 26 * bs, by], [bx + 26 * bs, by], [bx + 17 * bs, by + 9 * bs], [bx - 17 * bs, by + 9 * bs]], b % 2 ? "#8c4a34" : "#24506e");
      poly(ctx, [[bx, by - 34 * bs], [bx, by - 2 * bs], [bx + 19 * bs, by - 2 * bs]], "#fff6e0");
      poly(ctx, [[bx - 3 * bs, by - 28 * bs], [bx - 3 * bs, by - 2 * bs], [bx - 16 * bs, by - 2 * bs]], b % 3 ? "#ffd977" : "#ff9a7a");
      ctx.globalAlpha *= 0.5;
      ell(ctx, bx - 34 * bs, by + 8 * bs, 30 * bs, 3.2 * bs, "#dff6ff");
    }
    ctx.globalAlpha = 1;
  }

  function drawPalm(ctx, x, y, s, lean) {
    ctx.strokeStyle = "#6b4a2f"; ctx.lineWidth = Math.max(1.4, 3.4 * s); ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + lean * 12 * s, y - 26 * s, x + lean * 22 * s, y - 44 * s); ctx.stroke();
    var tx = x + lean * 22 * s, ty = y - 44 * s;
    ctx.strokeStyle = "#2e8b57"; ctx.lineWidth = Math.max(1.2, 3 * s);
    for (var i = 0; i < 6; i++) {
      var a = -Math.PI * (0.08 + i * 0.17);
      ctx.beginPath(); ctx.moveTo(tx, ty);
      ctx.quadraticCurveTo(tx + Math.cos(a) * 22 * s, ty + Math.sin(a) * 16 * s - 6 * s,
        tx + Math.cos(a) * 34 * s, ty + Math.sin(a) * 22 * s + 8 * s);
      ctx.stroke();
    }
  }

  function drawIsland(ctx, o, pr, t, withPad) {
    var s = pr.scale, x = pr.x, y = pr.y;
    var w = 300 * s, h = 74 * s;
    if (w < 14) return;
    ell(ctx, x, y + h * 0.34, w * 0.58, h * 0.30, "rgba(160,240,225,0.35)"); /* foam shelf */
    ell(ctx, x, y + h * 0.22, w * 0.52, h * 0.34, "#eed9a4");                 /* sand */
    poly(ctx, [[x - w * 0.46, y + h * 0.22], [x - w * 0.30, y - h * 0.42], [x - w * 0.05, y - h * 0.78],
      [x + w * 0.24, y - h * 0.55], [x + w * 0.46, y + h * 0.22]], "#2f7d4f");
    poly(ctx, [[x - w * 0.30, y - h * 0.42], [x - w * 0.05, y - h * 0.78], [x + w * 0.10, y - h * 0.40],
      [x - w * 0.12, y - h * 0.18]], "#3fa15f");
    var rand = U.rng(Math.floor(o.seed * 1000) + 17);
    var palms = o.palms || 4;
    for (var i = 0; i < palms; i++) {
      drawPalm(ctx, x + (rand() * 0.72 - 0.36) * w, y - h * (0.18 + rand() * 0.3),
        Math.max(0.14, s * (0.75 + rand() * 0.5)), rand() < 0.5 ? -1 : 1);
    }
    if (o.village || withPad) {
      for (var v = 0; v < 4; v++) {
        var hx = x + (v - 1.5) * w * 0.15 + (rand() - 0.5) * 10 * s;
        var hy = y - h * 0.16 - (v % 2) * h * 0.14, hs = Math.max(3, 17 * s);
        ctx.fillStyle = "#f6ead2"; ctx.fillRect(hx - hs / 2, hy - hs * 0.62, hs, hs * 0.62);
        poly(ctx, [[hx - hs * 0.62, hy - hs * 0.62], [hx, hy - hs * 1.12], [hx + hs * 0.62, hy - hs * 0.62]], "#b5503c");
        ctx.fillStyle = "#ffd977"; ctx.fillRect(hx - hs * 0.14, hy - hs * 0.44, hs * 0.28, hs * 0.3);
      }
    }
    if (o.lighthouse) {
      var lx = x + w * 0.34, ly = y - h * 0.30, ls = Math.max(6, 52 * s);
      ctx.fillStyle = "#f6ead2"; ctx.fillRect(lx - ls * 0.11, ly - ls, ls * 0.22, ls);
      ctx.fillStyle = "#d8544e";
      ctx.fillRect(lx - ls * 0.11, ly - ls * 0.72, ls * 0.22, ls * 0.16);
      ctx.fillRect(lx - ls * 0.11, ly - ls * 0.38, ls * 0.22, ls * 0.16);
      ell(ctx, lx, ly - ls * 1.04, ls * 0.13, ls * 0.13, "#ffe9a8");
    }
    if (withPad) {
      var py = y + h * 0.10, prr = Math.max(8, 62 * s);
      var pulse = 0.65 + 0.35 * Math.sin(t * 4.2);
      ell(ctx, x, py, prr, prr * 0.34, "#d8544e");
      ell(ctx, x, py, prr * 0.72, prr * 0.245, "#fff6e0");
      ell(ctx, x, py, prr * 0.42, prr * 0.145, "#d8544e");
      ell(ctx, x, py, prr * 0.17, prr * 0.06, "#fff6e0");
      /* Beacon column so the pad reads from far away. */
      var bg = ctx.createLinearGradient(0, py - 190 * s, 0, py);
      bg.addColorStop(0, "rgba(255,217,119,0)");
      bg.addColorStop(1, "rgba(255,217,119," + (0.42 * pulse) + ")");
      ctx.fillStyle = bg;
      ctx.fillRect(x - prr * 0.30, py - 190 * s, prr * 0.60, 190 * s);
      ctx.fillStyle = "#ffd977";
      ctx.font = "800 " + Math.max(9, 21 * s) + "px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("DROP", x, py - prr * 0.52);
    }
  }

  function drawRing(ctx, o, pr, t, gate) {
    var r = Math.max(7, (gate ? 96 : 118) * pr.scale);
    var x = pr.x, y = pr.y;
    var glow = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 1.55);
    glow.addColorStop(0, gate ? "rgba(110,240,220,0.30)" : "rgba(255,200,90,0.34)");
    glow.addColorStop(1, "rgba(255,200,90,0)");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, r * 1.55, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = gate ? "#37c8b4" : "#c9862b";
    ctx.lineWidth = Math.max(2, r * 0.17);
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = gate ? "#a8fff2" : "#ffd977";
    ctx.lineWidth = Math.max(1.4, r * 0.095);
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    /* Rotating marker beads show the ring is alive, not scenery. */
    for (var i = 0; i < 8; i++) {
      var a = t * 1.6 + i * Math.PI / 4 + o.seed;
      ell(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r, Math.max(1.6, r * 0.055),
        Math.max(1.6, r * 0.055), i % 2 ? "#fff3cf" : (gate ? "#37c8b4" : "#ff9a52"));
    }
    if (!gate && r > 26) {
      /* Little lift balloons tethered to the top of the ring. */
      [-0.62, 0.62].forEach(function (side) {
        var bx = x + side * r * 0.92, by = y - r * 1.16;
        line(ctx, bx, by + r * 0.12, x + side * r * 0.72, y - r * 0.72, "rgba(255,243,207,0.8)", Math.max(1, r * 0.02));
        ell(ctx, bx, by, r * 0.125, r * 0.16, side < 0 ? "#d8544e" : "#2e8fa3");
        ell(ctx, bx - r * 0.04, by - r * 0.05, r * 0.04, r * 0.07, "rgba(255,255,255,0.65)");
      });
    }
  }

  function drawBalloon(ctx, o, pr, t) {
    var s = Math.max(0.05, pr.scale), x = pr.x, y = pr.y + Math.sin(t * 1.3 + o.seed) * 7 * s;
    var r = 62 * s;
    if (r < 4) return;
    var stripes = ["#d8544e", "#f6ead2", "#2e8fa3", "#f6ead2", "#e8a13c"];
    for (var i = 0; i < stripes.length; i++) {
      ctx.fillStyle = stripes[i];
      ctx.beginPath();
      ctx.ellipse(x, y, r * (1 - Math.abs(i - 2) * 0.24), r * 1.12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ell(ctx, x - r * 0.34, y - r * 0.4, r * 0.20, r * 0.34, "rgba(255,255,255,0.45)");
    line(ctx, x - r * 0.5, y + r * 0.92, x - r * 0.26, y + r * 1.42, "#5a4030", Math.max(1, 2.4 * s));
    line(ctx, x + r * 0.5, y + r * 0.92, x + r * 0.26, y + r * 1.42, "#5a4030", Math.max(1, 2.4 * s));
    ctx.fillStyle = "#8a5a34";
    ctx.fillRect(x - r * 0.34, y + r * 1.42, r * 0.68, r * 0.44);
    ctx.fillStyle = "#6b4426";
    ctx.fillRect(x - r * 0.34, y + r * 1.42, r * 0.68, r * 0.12);
  }

  function drawStorm(ctx, o, pr, t) {
    var s = Math.max(0.05, pr.scale), x = pr.x, y = pr.y;
    var w = 210 * s;
    if (w < 10) return;
    var puffs = [[-0.42, 0.10, 0.34], [-0.16, -0.16, 0.42], [0.16, -0.22, 0.46], [0.44, 0.06, 0.34], [0, 0.14, 0.5]];
    puffs.forEach(function (p) { ell(ctx, x + p[0] * w, y + p[1] * w * 0.62, p[2] * w, p[2] * w * 0.58, "#3a4166"); });
    puffs.forEach(function (p) { ell(ctx, x + p[0] * w, y + p[1] * w * 0.62 - w * 0.07, p[2] * w * 0.82, p[2] * w * 0.44, "#565f8c"); });
    /* Rain curtain. */
    ctx.strokeStyle = "rgba(190,220,255,0.55)"; ctx.lineWidth = Math.max(1, 2 * s);
    ctx.beginPath();
    for (var i = 0; i < 16; i++) {
      var rx = x - w * 0.5 + (i / 15) * w;
      var off = ((t * 260 + i * 37) % 46) * s;
      ctx.moveTo(rx, y + w * 0.30 + off);
      ctx.lineTo(rx - 7 * s, y + w * 0.30 + off + 22 * s);
    }
    ctx.stroke();
    /* Lightning flicker. */
    if (Math.sin(t * 7 + o.seed * 9) > 0.72) {
      poly(ctx, [[x + w * 0.05, y + w * 0.26], [x - w * 0.10, y + w * 0.62], [x + w * 0.02, y + w * 0.62],
        [x - w * 0.08, y + w * 0.98], [x + w * 0.20, y + w * 0.52], [x + w * 0.08, y + w * 0.52]],
        "#ffe97a");
    }
  }

  function drawBirds(ctx, o, pr, t) {
    var s = Math.max(0.05, pr.scale);
    ctx.strokeStyle = "#22304f"; ctx.lineCap = "round";
    for (var i = 0; i < 7; i++) {
      var row = Math.ceil(i / 2), side = i === 0 ? 0 : (i % 2 ? -1 : 1);
      var bx = pr.x + side * row * 34 * s, by = pr.y + row * 17 * s + Math.sin(t * 3 + i) * 3 * s;
      var flap = Math.sin(t * 11 + i * 1.3) * 9 * s, wing = 17 * s;
      ctx.lineWidth = Math.max(1.2, 3.4 * s);
      ctx.beginPath();
      ctx.moveTo(bx - wing, by - flap);
      ctx.quadraticCurveTo(bx - wing * 0.4, by + 3 * s, bx, by);
      ctx.quadraticCurveTo(bx + wing * 0.4, by + 3 * s, bx + wing, by - flap);
      ctx.stroke();
      ell(ctx, bx, by + 1.5 * s, 5.5 * s, 3.4 * s, "#f6ead2");
    }
  }

  function drawCloud(ctx, c, state, W, H) {
    var near = U.clamp(1 - c.z, 0, 1);
    var persp = 0.10 + Math.pow(near, 2) * 1.7;
    var x = W * 0.5 + (c.x - state.plane.x * 0.6) * W * 0.42 * persp;
    var y = H * (0.10 + c.y * 0.62) + near * H * 0.16;
    var w = Math.min(330, 150 * c.s * persp);
    /* Near clouds sweep past the wingtips, never across the aircraft or ring. */
    if (c.z <= 0.45 && Math.abs(x - W / 2) < 370 && y > 140) {
      x += (x >= W / 2 ? 1 : -1) * 330;
      w *= 0.66;
    }
    if (w < 12 || x < -w || x > W + w) return;
    var base = c.dark ? "#4a5178" : "#f7c9b8";
    var top = c.dark ? "#626b96" : "#fff1dc";
    ctx.globalAlpha = c.z <= 0.45 ? 0.66 : 0.92;
    ell(ctx, x, y, w * 0.52, w * 0.20, base);
    ell(ctx, x - w * 0.30, y + w * 0.03, w * 0.32, w * 0.16, base);
    ell(ctx, x + w * 0.30, y + w * 0.03, w * 0.34, w * 0.17, base);
    ell(ctx, x - w * 0.08, y - w * 0.10, w * 0.36, w * 0.19, top);
    ell(ctx, x + w * 0.20, y - w * 0.06, w * 0.28, w * 0.15, top);
    ctx.globalAlpha = 1;
  }

  function drawRunway(ctx, state, W, H) {
    var z = state.world.runwayZ, p = state.plane;
    var near = U.clamp(1.18 - z, 0.04, 1.18);
    var cx = W * 0.5 - p.x * W * 0.30 * near;
    var horizon = H * 0.435;
    var topY = horizon + near * H * 0.05;
    var botY = H * 1.02;
    var topW = 26 + near * 150, botW = 130 + near * 620;
    /* The strip sits on its own green island with a village beside it. */
    ell(ctx, cx, topY + (botY - topY) * 0.42, botW * 0.74, (botY - topY) * 0.44, "#eed9a4");
    ell(ctx, cx, topY + (botY - topY) * 0.38, botW * 0.66, (botY - topY) * 0.40, "#2f7d4f");
    ctx.globalAlpha = 0.35;
    ell(ctx, cx - botW * 0.38, topY + (botY - topY) * 0.30, botW * 0.20, (botY - topY) * 0.13, "#3fa15f");
    ell(ctx, cx + botW * 0.40, topY + (botY - topY) * 0.44, botW * 0.22, (botY - topY) * 0.15, "#256b42");
    ell(ctx, cx - botW * 0.30, topY + (botY - topY) * 0.62, botW * 0.18, (botY - topY) * 0.12, "#256b42");
    ctx.globalAlpha = 1;
    poly(ctx, [[cx - topW, topY], [cx + topW, topY], [cx + botW * 0.42, botY], [cx - botW * 0.42, botY]], "#39415c");
    poly(ctx, [[cx - topW, topY], [cx + topW, topY], [cx + botW * 0.42, botY], [cx - botW * 0.42, botY]], "rgba(255,255,255,0.05)");
    /* Threshold + centreline dashes rushing toward the pilot. */
    ctx.fillStyle = "#fff6e0";
    for (var i = 0; i < 6; i++) {
      var tx = cx - topW * 0.8 + i * topW * 0.32;
      ctx.fillRect(tx, topY + 3, Math.max(2, topW * 0.16), Math.max(2, near * 9));
    }
    for (var d = 0; d < 7; d++) {
      var f = ((d / 7) + (state.world.time * 0.22) % (1 / 7));
      var dy = topY + Math.pow(f, 1.7) * (botY - topY);
      var dw = U.lerp(3, 17, f) * (0.5 + near * 0.6);
      ctx.fillRect(cx - dw / 2, dy, dw, Math.max(3, f * 44));
    }
    /* Edge lights + PAPI glide lights: two white, two red = on path. */
    for (var e = 0; e <= 6; e++) {
      var ef = e / 6, ey = topY + Math.pow(ef, 1.7) * (botY - topY);
      var ew = U.lerp(topW, botW * 0.42, Math.pow(ef, 1.4));
      var er = 2 + ef * 5;
      ell(ctx, cx - ew - 7, ey, er, er, "#ffd977");
      ell(ctx, cx + ew + 7, ey, er, er, "#ffd977");
    }
    var papiY = topY + near * 34;
    for (var pi = 0; pi < 4; pi++) {
      var onPath = state.onPath;
      ell(ctx, cx - topW - 58 + pi * 17, papiY, 6.5, 6.5,
        pi < 2 ? "#ffffff" : (onPath ? "#ff5a4e" : "#ffb15e"));
    }
    ctx.font = "900 " + Math.max(12, 14 + near * 11) + "px Trebuchet MS, sans-serif";
    ctx.textAlign = "right";
    ctx.lineWidth = 4; ctx.strokeStyle = "rgba(13,20,40,0.8)";
    ctx.strokeText("EMBER STRIP", cx - topW - 30, topY + 4);
    ctx.fillStyle = "#fff6e0";
    ctx.fillText("EMBER STRIP", cx - topW - 30, topY + 4);
    drawPalm(ctx, cx - botW * 0.52, topY + (botY - topY) * 0.36, 0.7 + near * 1.25, -1);
    drawPalm(ctx, cx + botW * 0.50, topY + (botY - topY) * 0.42, 0.7 + near * 1.35, 1);
    drawPalm(ctx, cx - botW * 0.44, topY + (botY - topY) * 0.58, 0.6 + near, 1);
  }

  function drawPlane(ctx, state, W, H) {
    var p = state.plane, t = state.world.time;
    var cx = W * 0.5 + p.bank * 26;
    var cy = H * 0.635 - p.pitch * 20 + Math.sin(t * 2.2) * 3.5;
    /* Sea shadow far below sells the altitude. */
    var shadowScale = U.clamp(1.25 - p.alt / 4200, 0.42, 1.05);
    ctx.globalAlpha = 0.30 * shadowScale;
    ell(ctx, cx + 44, H * 0.94, 215 * shadowScale, 25 * shadowScale, "#06263c");
    ell(ctx, cx + 44, H * 0.94, 62 * shadowScale, 40 * shadowScale, "#06263c");
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-p.bank * 0.40);
    var S = 0.94; /* wingspan ~570px: hero aircraft, terrain still visible */

    /* Wingtip contrails streaming back through the turn. */
    [-1, 1].forEach(function (side) {
      for (var c = 0; c < 7; c++) {
        ctx.globalAlpha = 0.20 - c * 0.024;
        ell(ctx, side * (308 + c * 13) * S, (16 + c * 17 + Math.sin(t * 7 + c) * 3) * S,
          (16 + c * 9) * S, (4.5 + c * 1.7) * S, "#ffffff");
      }
    });
    ctx.globalAlpha = 1;

    /* Floats (it is a seaplane courier) on struts, below the wings. */
    [-1, 1].forEach(function (side) {
      ctx.strokeStyle = "#5a4030"; ctx.lineWidth = 5 * S;
      ctx.beginPath();
      ctx.moveTo(side * 58 * S, 34 * S); ctx.lineTo(side * 104 * S, 92 * S);
      ctx.moveTo(side * 150 * S, 26 * S); ctx.lineTo(side * 108 * S, 92 * S);
      ctx.stroke();
      poly(ctx, [[side * 66 * S, 92 * S], [side * 150 * S, 92 * S], [side * 168 * S, 108 * S],
        [side * 150 * S, 122 * S], [side * 74 * S, 122 * S], [side * 58 * S, 106 * S]], "#2e8fa3");
      poly(ctx, [[side * 66 * S, 92 * S], [side * 150 * S, 92 * S], [side * 158 * S, 101 * S],
        [side * 70 * S, 101 * S]], "#f6ead2");
    });

    /* Main wing: cream, coral tips, teal cheatline, aileron seams, roundels. */
    [-1, 1].forEach(function (side) {
      poly(ctx, [[side * 34 * S, -34 * S], [side * 302 * S, -8 * S], [side * 318 * S, 12 * S],
        [side * 300 * S, 40 * S], [side * 40 * S, 52 * S]], "#f6ead2");
      poly(ctx, [[side * 252 * S, -13 * S], [side * 302 * S, -8 * S], [side * 318 * S, 12 * S],
        [side * 300 * S, 40 * S], [side * 252 * S, 36 * S]], "#d8544e");
      poly(ctx, [[side * 40 * S, 30 * S], [side * 300 * S, 20 * S], [side * 300 * S, 40 * S],
        [side * 40 * S, 52 * S]], "#2e8fa3");
      line(ctx, side * 120 * S, -26 * S, side * 122 * S, 46 * S, "rgba(90,64,48,0.4)", 2);
      line(ctx, side * 196 * S, -18 * S, side * 198 * S, 42 * S, "rgba(90,64,48,0.4)", 2);
      ell(ctx, side * 162 * S, 8 * S, 25 * S, 15 * S, "#2e8fa3");
      ell(ctx, side * 162 * S, 8 * S, 16 * S, 9.5 * S, "#f6ead2");
      ell(ctx, side * 162 * S, 8 * S, 8 * S, 5 * S, "#d8544e");
    });
    /* Navigation lights, lit. */
    var blink = Math.sin(t * 6) > 0.2 ? 1 : 0.35;
    ctx.globalAlpha = blink;
    ell(ctx, -314 * S, 12 * S, 9 * S, 9 * S, "#ff5a4e");
    ell(ctx, 314 * S, 12 * S, 9 * S, 9 * S, "#4ee88a");
    ctx.globalAlpha = 1;

    /* Tailplane + fin with the company mark. */
    [-1, 1].forEach(function (side) {
      poly(ctx, [[side * 16 * S, 128 * S], [side * 118 * S, 142 * S], [side * 124 * S, 158 * S],
        [side * 20 * S, 162 * S]], "#f6ead2");
      poly(ctx, [[side * 92 * S, 138 * S], [side * 118 * S, 142 * S], [side * 124 * S, 158 * S],
        [side * 92 * S, 156 * S]], "#d8544e");
    });
    poly(ctx, [[-13 * S, 96 * S], [0, 58 * S], [13 * S, 96 * S], [15 * S, 164 * S], [-15 * S, 164 * S]], "#d8544e");

    /* Fuselage: coral spine tapering to the cowling. */
    poly(ctx, [[-42 * S, -96 * S], [42 * S, -96 * S], [50 * S, -10 * S], [34 * S, 92 * S],
      [15 * S, 158 * S], [-15 * S, 158 * S], [-34 * S, 92 * S], [-50 * S, -10 * S]], "#d8544e");
    poly(ctx, [[-42 * S, -96 * S], [-9 * S, -96 * S], [-13 * S, 90 * S], [-34 * S, 92 * S],
      [-50 * S, -10 * S]], "rgba(255,190,150,0.38)");
    poly(ctx, [[-14 * S, -92 * S], [14 * S, -92 * S], [16 * S, 120 * S], [-16 * S, 120 * S]], "#f6ead2");

    /* Parcel crates strapped behind the canopy — the cargo is the story. */
    [[-27, 66], [4, 72]].forEach(function (pos, i) {
      var bx = pos[0] * S, by = pos[1] * S, bs = 27 * S;
      ctx.fillStyle = i ? "#c98d4e" : "#b57a3e";
      ctx.fillRect(bx, by, bs, bs * 0.86);
      ctx.strokeStyle = "#6b4426"; ctx.lineWidth = 2.4 * S;
      ctx.strokeRect(bx, by, bs, bs * 0.86);
      line(ctx, bx + bs / 2, by, bx + bs / 2, by + bs * 0.86, "#6b4426", 2.4 * S);
      line(ctx, bx, by + bs * 0.43, bx + bs, by + bs * 0.43, "#6b4426", 2.4 * S);
    });

    /* Company mark on the fin, painted over the spine so it always reads. */
    ctx.fillStyle = "#d8544e";
    ctx.font = "900 " + 20 * S + "px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SP", 0, 152 * S);

    /* Canopy: glossy teal glass, pilot silhouette, fluttering scarf. */
    ell(ctx, 0, -12 * S, 34 * S, 49 * S, "#173a4d");
    ell(ctx, 0, -15 * S, 29 * S, 44 * S, "#2e7d9b");
    ell(ctx, -10 * S, -38 * S, 9 * S, 20 * S, "rgba(210,245,255,0.75)");
    ell(ctx, 0, 8 * S, 13 * S, 15 * S, "#f2c79b");            /* pilot head */
    poly(ctx, [[-14 * S, 2 * S], [14 * S, 2 * S], [12 * S, -10 * S], [-12 * S, -10 * S]], "#6b4426"); /* cap */
    ctx.strokeStyle = "#ffd977"; ctx.lineWidth = 6 * S; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(6 * S, 20 * S);
    ctx.quadraticCurveTo(30 * S + Math.sin(t * 13) * 7 * S, 34 * S, 44 * S + Math.sin(t * 13 + 1) * 9 * S, 52 * S);
    ctx.stroke();
    /* Windscreen frame + rivet line. */
    ctx.strokeStyle = "rgba(23,42,61,0.85)"; ctx.lineWidth = 3 * S;
    ctx.beginPath(); ctx.ellipse(0, -12 * S, 34 * S, 49 * S, 0, 0, Math.PI * 2); ctx.stroke();
    line(ctx, -33 * S, -12 * S, 33 * S, -12 * S, "rgba(23,42,61,0.7)", 2.4 * S);

    /* Cowling + spinning prop blur at the nose. */
    ell(ctx, 0, -104 * S, 37 * S, 24 * S, "#8c3a34");
    ell(ctx, 0, -108 * S, 30 * S, 18 * S, "#a8443c");
    ctx.save();
    ctx.translate(0, -122 * S);
    ctx.globalAlpha = 0.18;
    ell(ctx, 0, 0, 108 * S, 13 * S, "#e8f2f8");
    ctx.globalAlpha = 0.42;
    ctx.rotate(Math.sin(p.prop) * 0.16);
    ell(ctx, 0, 0, 104 * S, 5.5 * S, "#33415c");
    ctx.restore();
    ell(ctx, 0, -122 * S, 10 * S, 10 * S, "#ffd977");
    ctx.restore();

    /* Damage flash washes the whole frame, briefly. */
    if (p.flash > 0) {
      ctx.fillStyle = "rgba(255,70,50," + (p.flash * 0.30) + ")";
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawSpeedLines(ctx, state, W, H) {
    var p = state.plane;
    if (p.speed < 138 && state.mode !== "play") return;
    var strength = U.clamp((p.speed - 132) / 60, 0, 1);
    if (strength <= 0) return;
    ctx.strokeStyle = "rgba(255,246,225," + (0.26 * strength) + ")";
    ctx.lineWidth = 2.4; ctx.lineCap = "round";
    var rand = U.rng(Math.floor(state.world.time * 14) + 5);
    ctx.beginPath();
    for (var i = 0; i < 26; i++) {
      var side = rand() < 0.5 ? -1 : 1;
      var x = W / 2 + side * (330 + rand() * 300);
      var y = rand() * H;
      /* Streaks radiate outward from the flight path, like rushing air. */
      var dx = x - W / 2, dy = y - H * 0.44;
      var mag = Math.sqrt(dx * dx + dy * dy) || 1;
      var len = 30 + rand() * 62 * strength;
      ctx.moveTo(x, y); ctx.lineTo(x + dx / mag * len, y + dy / mag * len);
    }
    ctx.stroke();
  }

  function drawRain(ctx, state, W, H) {
    if (SP.MISSIONS[state.plane.mission].id !== "landing") return;
    ctx.strokeStyle = "rgba(200,228,255,0.42)"; ctx.lineWidth = 1.8; ctx.lineCap = "round";
    var rand = U.rng(Math.floor(state.world.time * 18) + 31);
    ctx.beginPath();
    for (var i = 0; i < 110; i++) {
      var x = rand() * (W + 120) - 60, y = rand() * H;
      ctx.moveTo(x, y); ctx.lineTo(x - 9, y + 30);
    }
    ctx.stroke();
  }

  function drawScene(ctx, state, W, H) {
    var world = state.world, p = state.plane;
    ctx.save();
    if (p.shake > 0) {
      ctx.translate((Math.random() - 0.5) * 15 * p.shake, (Math.random() - 0.5) * 11 * p.shake);
    }
    drawSky(ctx, state, W, H);
    drawBackdropIslands(ctx, state, W, H);
    drawSea(ctx, state, W, H);

    /* Far clouds behind the action, near clouds in front of it. */
    world.clouds.filter(function (c) { return c.z > 0.45; })
      .forEach(function (c) { drawCloud(ctx, c, state, W, H); });

    if (SP.MISSIONS[p.mission].id === "landing") drawRunway(ctx, state, W, H);

    var sorted = world.objects.slice().sort(function (a, b) { return b.z - a.z; });
    sorted.forEach(function (o) {
      var pr = SP.world.project(world, p, o, W, H);
      if (pr.x < -420 || pr.x > W + 420) return;
      if (o.kind === "isle") drawIsland(ctx, o, pr, world.time, false);
      else if (o.kind === "pad") drawIsland(ctx, o, pr, world.time, true);
      else if (o.kind === "ring") drawRing(ctx, o, pr, world.time, false);
      else if (o.kind === "gate") drawRing(ctx, o, pr, world.time, true);
      else if (o.kind === "balloon") drawBalloon(ctx, o, pr, world.time);
      else if (o.kind === "storm") drawStorm(ctx, o, pr, world.time);
      else if (o.kind === "birds") drawBirds(ctx, o, pr, world.time);
    });

    /* Falling parcels with a little parachute. */
    world.parcels.forEach(function (parcel) {
      ctx.fillStyle = "#d8544e";
      ctx.beginPath(); ctx.arc(parcel.x, parcel.y - 14, 17, Math.PI, 0); ctx.fill();
      line(ctx, parcel.x - 16, parcel.y - 14, parcel.x, parcel.y + 2, "#fff6e0", 1.6);
      line(ctx, parcel.x + 16, parcel.y - 14, parcel.x, parcel.y + 2, "#fff6e0", 1.6);
      ctx.fillStyle = "#b57a3e"; ctx.fillRect(parcel.x - 10, parcel.y, 20, 17);
      ctx.strokeStyle = "#6b4426"; ctx.lineWidth = 2; ctx.strokeRect(parcel.x - 10, parcel.y, 20, 17);
    });

    drawPlane(ctx, state, W, H);

    world.clouds.filter(function (c) { return c.z <= 0.45; })
      .forEach(function (c) { drawCloud(ctx, c, state, W, H); });

    /* Particles + floating score text. */
    world.particles.forEach(function (pt) {
      ctx.globalAlpha = U.clamp(pt.life * 1.6, 0, 1);
      ell(ctx, pt.x, pt.y, pt.r, pt.r, pt.colour);
    });
    ctx.globalAlpha = 1;
    ctx.textAlign = "center";
    world.floaters.forEach(function (f) {
      ctx.globalAlpha = U.clamp(f.life, 0, 1);
      ctx.font = "900 25px Trebuchet MS, sans-serif";
      ctx.lineWidth = 5; ctx.strokeStyle = "rgba(16,24,46,0.85)";
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.colour; ctx.fillText(f.text, f.x, f.y);
    });
    ctx.globalAlpha = 1;

    drawSpeedLines(ctx, state, W, H);
    drawRain(ctx, state, W, H);
    ctx.restore();

    /* Flight-path marker: where the nose is actually going. */
    if (state.mode === "play") {
      var mx = W / 2 + p.bank * 54, my = H * 0.40 - p.pitch * 34;
      ctx.strokeStyle = "rgba(255,246,225,0.9)"; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(mx, my, 13, 0, Math.PI * 2); ctx.stroke();
      line(ctx, mx - 26, my, mx - 15, my, "rgba(255,246,225,0.9)", 2.6);
      line(ctx, mx + 15, my, mx + 26, my, "rgba(255,246,225,0.9)", 2.6);
      ell(ctx, mx, my, 2.6, 2.6, "#ffd977");
    }
    /* Vignette keeps the eye on the aircraft. */
    var v = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
    v.addColorStop(0, "rgba(8,12,28,0)"); v.addColorStop(1, "rgba(8,12,28,0.38)");
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }

  SP.render = { drawScene: drawScene, drawPlane: drawPlane };
})(window.SKYPOST);
