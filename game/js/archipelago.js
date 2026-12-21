/* SKYPOST archipelago: the named places, fleets and lights of the Ember
   Archipelago. Render asks this module what the world looks like in each
   biome; world generation asks it where the landmarks stand. Keeping the
   geography in one authored table means the HUD, the title screen and the
   renderer all name the same islands the pilot actually flies over. */
(function (SP) {
  "use strict";

  /* The three lights a sortie can be flown in. Sky and sea stops are
     [offset, colour] pairs the renderer turns into gradients; sun is the
     disc position as a fraction of the frame; ridge tones paint the far
     island silhouettes from nearest-dark to farthest-pale. */
  var BIOMES = {
    dusk: {
      label: "Ember dusk",
      sky: [[0, "#1c2a57"], [0.42, "#46639e"], [0.74, "#d97e8c"], [1, "#ffc46b"]],
      sea: [[0, "#e8956d"], [0.10, "#4e8fa8"], [0.42, "#1f6f8b"], [1, "#0d3d5c"]],
      ridge: ["#3d4a7d", "#4c5a8c", "#5d6a9c"],
      sunX: 0.30, sunY: 0.375, stars: true,
      glitter: ["#ffd98f", "#fff3cf"], reef: "#7fe3d4",
      cloudLit: "#ffd9a8", cloudShade: "#8fa3d9"
    },
    dawn: {
      label: "Teal dawn",
      sky: [[0, "#123a5e"], [0.45, "#1f7a8c"], [0.78, "#7fd1ae"], [1, "#ffe9a8"]],
      sea: [[0, "#ffe9a8"], [0.12, "#3fae9c"], [0.45, "#14707e"], [1, "#0a4058"]],
      ridge: ["#175263", "#1f6f6a", "#2f8f74"],
      sunX: 0.30, sunY: 0.30, stars: true,
      glitter: ["#fff3cf", "#b8f2dc"], reef: "#a8ecdf",
      cloudLit: "#fff1dc", cloudShade: "#7fb8c9"
    },
    day: {
      label: "Turquoise day",
      sky: [[0, "#1d7fd6"], [0.45, "#4fc3e8"], [0.8, "#a8ecdf"], [1, "#eaffd9"]],
      sea: [[0, "#b8f2dc"], [0.12, "#35c4b5"], [0.45, "#1198b8"], [1, "#076b96"]],
      ridge: ["#1e7a5a", "#2b9a68", "#57b877"],
      sunX: 0.78, sunY: 0.16, stars: false,
      glitter: ["#ffffff", "#dff6ff"], reef: "#eaffd9",
      cloudLit: "#ffffff", cloudShade: "#bfe6f2"
    }
  };

  /* Named landmarks. x is where the backdrop ridge sits across the sky,
     h/w its size as frame fractions, tone picks the ridge shade, and the
     note is what the courier log says about the place. Two volcanoes
     smoke; Home Cay carries the lighthouse the pilot steers by. */
  var LANDMARKS = [
    { name: "Mount Cinder", x: 0.06, h: 0.16, w: 0.30, tone: 0, volcano: true,
      note: "Smokes at dusk; ring chain threads its crater rim." },
    { name: "Lantern Cay", x: 0.34, h: 0.10, w: 0.24, tone: 1, volcano: false,
      note: "Village pads lit for parcel drops after dark." },
    { name: "Reef Sisters", x: 0.62, h: 0.13, w: 0.28, tone: 0, volcano: false,
      note: "Twin peaks over the turquoise shallows." },
    { name: "Mount Ember", x: 0.88, h: 0.18, w: 0.32, tone: 1, volcano: true,
      note: "Ember Strip runway is cut into its shore." },
    { name: "Home Cay", x: 0.50, h: 0.07, w: 0.20, tone: 2, volcano: false,
      note: "Lighthouse, fuel dock and the courier office." }
  ];

  /* The fishing fleet that works the straits. Each boat kind has a hull
     colour, a sail colour and a speed factor; the renderer scatters a
     seeded fleet of these across the sea so no frame is empty water. */
  var BOAT_KINDS = [
    { kind: "sloop", hull: "#8c4a34", sail: "#fff6e0", jib: "#ffd977", speed: 1.0 },
    { kind: "cutter", hull: "#24506e", sail: "#fff6e0", jib: "#ff9a7a", speed: 1.25 },
    { kind: "dhow", hull: "#6b4426", sail: "#ffe9a8", jib: "#fff6e0", speed: 0.8 },
    { kind: "catboat", hull: "#175263", sail: "#dff6ff", jib: "#ffd977", speed: 0.95 }
  ];

  /* Weather the archipelago throws at a courier, worst last. gust is the
     sideways push in bank units, rain how hard it falls, and the brief is
     the line the mission card shows when the cell is on the route. */
  var WEATHER = [
    { id: "calm", label: "Calm trade wind", gust: 0.10, rain: 0,
      brief: "Steady air off the reef. Enjoy it." },
    { id: "breeze", label: "Reef breeze", gust: 0.22, rain: 0,
      brief: "Crosswind over the shallows; mind the drift." },
    { id: "squall", label: "Passing squall", gust: 0.38, rain: 0.4,
      brief: "Rain cell on the route. Hull and fuel both matter." },
    { id: "storm", label: "Ember storm", gust: 0.55, rain: 1,
      brief: "Ride the glide path; the strip is lit for you." }
  ];

  /* Cargo the seaplane carries, in the order it is loaded. weight is in
     kilograms and feeds the fuel burn: a full hold climbs slower and
     drinks faster, which is why dropping early is a real decision. */
  var CARGO = [
    { item: "Mail sacks", weight: 18, fragile: false },
    { item: "Medicine crate", weight: 24, fragile: true },
    { item: "Lantern oil", weight: 30, fragile: true },
    { item: "Chart tubes", weight: 6, fragile: false },
    { item: "Birthday parcel", weight: 9, fragile: true }
  ];

  function biome(id) {
    return BIOMES[id] || BIOMES.dusk;
  }

  /* Sorties rotate through the lights so a long session never looks the
     same twice: sortie 1 at dusk, 2 at dawn, 3 in bright day, repeat. */
  function biomeForSortie(sortie) {
    return ["dusk", "dawn", "day"][(sortie - 1) % 3];
  }

  function gradient(ctx, stops, x0, y0, x1, y1) {
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(function (stop) { g.addColorStop(stop[0], stop[1]); });
    return g;
  }

  /* One sailboat at screen position (x, y), scale s, kind index k.
     Hull, mainsail, jib and a fading wake; alpha is the caller's. */
  function drawBoat(ctx, x, y, s, k) {
    var boat = BOAT_KINDS[k % BOAT_KINDS.length];
    function poly(pts, colour) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fill();
    }
    poly([[x - 26 * s, y], [x + 26 * s, y], [x + 17 * s, y + 9 * s],
      [x - 17 * s, y + 9 * s]], boat.hull);
    poly([[x, y - 34 * s], [x, y - 2 * s], [x + 19 * s, y - 2 * s]], boat.sail);
    poly([[x - 3 * s, y - 28 * s], [x - 3 * s, y - 2 * s],
      [x - 16 * s, y - 2 * s]], boat.jib);
    ctx.globalAlpha *= 0.5;
    ctx.fillStyle = "#dff6ff";
    ctx.beginPath();
    ctx.ellipse(x - 34 * s, y + 8 * s, 30 * s, 3.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  /* The seeded fleet: nine boats at fixed depths, drifting with time and
     wrapping around the frame, nearer boats larger and more opaque. */
  function drawFleet(ctx, state, W, H, horizon) {
    var rand = SP.U.rng(20261221);
    for (var b = 0; b < 9; b++) {
      var depth = 0.12 + rand() * 0.8;
      var kind = Math.floor(rand() * BOAT_KINDS.length);
      var speed = BOAT_KINDS[kind].speed;
      var x = ((rand() * W + state.world.time * (4 + depth * 14) * speed) % (W + 160)) - 80;
      var y = horizon + 26 + depth * (H - horizon - 90);
      var s = 0.35 + depth * 1.15;
      ctx.globalAlpha = 0.55 + depth * 0.45;
      drawBoat(ctx, x, y, s, kind);
    }
    ctx.globalAlpha = 1;
  }

  /* Reef shallows: pale turquoise patches where the water thins over
     coral, seeded so they hold still while the waves stream past. */
  function drawReefs(ctx, state, W, H, horizon) {
    var rand = SP.U.rng(99);
    var colour = biome(state.world.biome).reef;
    for (var q = 0; q < 12; q++) {
      var x = rand() * W;
      var y = horizon + 30 + Math.pow(rand(), 1.4) * (H - horizon - 60);
      ctx.globalAlpha = 0.075;
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.ellipse(x, y, 44 + rand() * 84, 6 + rand() * 11, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* Wingtip contrails: seven fading puffs a side, streaming back and
     outward through the turn. Drawn in plane space, before the wing. */
  function drawContrails(ctx, t, S) {
    [-1, 1].forEach(function (side) {
      for (var c = 0; c < 7; c++) {
        ctx.globalAlpha = 0.20 - c * 0.024;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.ellipse(side * (308 + c * 13) * S,
          (16 + c * 17 + Math.sin(t * 7 + c) * 3) * S,
          (16 + c * 9) * S, (4.5 + c * 1.7) * S, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.globalAlpha = 1;
  }

  /* The courier route, leg by leg. Each leg names where it starts, where
     it ends, the heading to steer and what the pilot is carrying; the
     mission card and the end-of-sortie log read from this table so the
     story the HUD tells is the route the world actually spawns. */
  var ROUTE = [
    { leg: 1, from: "Home Cay", to: "Mount Cinder", heading: 128,
      cargo: "Mail sacks", task: "Thread 5 golden rings over the reef" },
    { leg: 2, from: "Mount Cinder", to: "Lantern Cay", heading: 214,
      cargo: "Medicine crate", task: "Drop 3 parcels on the lit island pads" },
    { leg: 3, from: "Lantern Cay", to: "Ember Strip", heading: 359,
      cargo: "Lantern oil", task: "Ride the glide path onto Ember Strip" },
    { leg: 4, from: "Ember Strip", to: "Reef Sisters", heading: 74,
      cargo: "Chart tubes", task: "Thread the ring chain in bright day" },
    { leg: 5, from: "Reef Sisters", to: "Home Cay", heading: 262,
      cargo: "Birthday parcel", task: "Bring every parcel home before dark" }
  ];

  /* Pilot ranks earned across sorties. Score thresholds are cumulative;
     the title screen shows the rank the pilot has reached and the next
     one still to earn, so a finished sortie always points at another. */
  var RANKS = [
    { score: 0, title: "Deckhand", note: "First wings over the reef." },
    { score: 2500, title: "Reef Runner", note: "Knows the ring chain by heart." },
    { score: 6000, title: "Parcel Pilot", note: "Drops land where they are aimed." },
    { score: 12000, title: "Storm Courier", note: "Flies the glide path in rain." },
    { score: 22000, title: "Archipelago Ace", note: "Every island knows the sound." },
    { score: 40000, title: "Skypost Legend", note: "The lighthouse blinks for you." }
  ];

  function rankForScore(score) {
    var held = RANKS[0], next = null;
    for (var i = 0; i < RANKS.length; i++) {
      if (score >= RANKS[i].score) held = RANKS[i];
      else { next = RANKS[i]; break; }
    }
    return { held: held, next: next };
  }

  /* Landing grades, read off hull, fuel and glide discipline at
     touchdown. The end screen shows the grade and the line that goes
     with it; a rough arrival still completes the sortie, it just
     remembers itself in the hull percentage. */
  var LANDING_GRADES = [
    { minHull: 90, grade: "Feather", line: "Touchdown like the sea was glass." },
    { minHull: 70, grade: "Clean", line: "On the strip, on the numbers." },
    { minHull: 45, grade: "Firm", line: "An arrival the floats will remember." },
    { minHull: 20, grade: "Rough", line: "Home, bent, and still flying." },
    { minHull: 0, grade: "Salvage", line: "The parcels made it. Mostly." }
  ];

  function landingGrade(hull) {
    for (var i = 0; i < LANDING_GRADES.length; i++) {
      if (hull >= LANDING_GRADES[i].minHull) return LANDING_GRADES[i];
    }
    return LANDING_GRADES[LANDING_GRADES.length - 1];
  }

  /* Fuel planning: burn grows with throttle squared, so the log can
     warn the pilot before the gauge does. reserveMinutes is how long
     the remaining fuel lasts at the current throttle setting. */
  function fuelPlan(fuel, throttle) {
    var burnPerMinute = 2.2 + throttle * throttle * 7.5;
    var minutes = fuel / burnPerMinute;
    return {
      burnPerMinute: burnPerMinute,
      reserveMinutes: minutes,
      warning: minutes < 4 ? "Fuel critical — land or drop weight"
        : minutes < 8 ? "Fuel low — plan the strip"
        : "Fuel comfortable"
    };
  }

  /* The courier log lines shown between missions, one per leg, written
     the way the office clerk would enter them after each delivery. */
  var LOG_LINES = [
    "Rings threaded over the reef; gulls unimpressed.",
    "Parcels away over Lantern Cay; pads lit, aim true.",
    "Glide path ridden through the rain to Ember Strip.",
    "Bright-day ring chain flown past the Reef Sisters.",
    "Every parcel home before dark. Kettle on."
  ];

  function logLine(leg) {
    return LOG_LINES[(leg - 1) % LOG_LINES.length];
  }

  /* Harbours the courier serves. Each has a dock heading, a lantern
     colour the pads are lit with, and the goods waiting on its jetty.
     The renderer strings lantern lights along the shore of every
     village island from this table, so a pad reads as inhabited. */
  var HARBOURS = [
    { name: "Home Cay dock", heading: 262, lantern: "#ffd977",
      goods: ["Mail sacks", "Chart tubes"], boats: 4 },
    { name: "Lantern Cay jetty", heading: 214, lantern: "#ffb36b",
      goods: ["Medicine crate", "Lantern oil"], boats: 3 },
    { name: "Ember Strip apron", heading: 359, lantern: "#9fe8b1",
      goods: ["Birthday parcel"], boats: 1 },
    { name: "Reef Sisters anchorage", heading: 74, lantern: "#7fe3d4",
      goods: ["Mail sacks", "Medicine crate"], boats: 5 },
    { name: "Cinder crater camp", heading: 128, lantern: "#ff9a7a",
      goods: ["Chart tubes", "Lantern oil"], boats: 2 }
  ];

  /* Lantern string along a shore: posts with glowing lamps, sagging
     wire between them, reflections trembling on the water below.
     x/y is the centre of the string, width its span, t the world time
     that makes each lamp breathe at its own rate. */
  function drawLanternString(ctx, x, y, width, t, colour) {
    var posts = 7;
    var lampY = [];
    ctx.strokeStyle = "rgba(40,30,20,0.8)";
    ctx.lineWidth = 2;
    for (var i = 0; i < posts; i++) {
      var px = x - width / 2 + (width / (posts - 1)) * i;
      var sag = Math.sin((i / (posts - 1)) * Math.PI) * width * 0.045;
      var py = y - width * 0.10 + sag;
      lampY.push([px, py]);
      ctx.beginPath();
      ctx.moveTo(px, y + width * 0.03);
      ctx.lineTo(px, py);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(40,30,20,0.55)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (var w = 0; w < lampY.length; w++) {
      if (w === 0) ctx.moveTo(lampY[w][0], lampY[w][1]);
      else {
        var midX = (lampY[w - 1][0] + lampY[w][0]) / 2;
        var midY = Math.max(lampY[w - 1][1], lampY[w][1]) + width * 0.035;
        ctx.quadraticCurveTo(midX, midY, lampY[w][0], lampY[w][1]);
      }
    }
    ctx.stroke();
    for (var l = 0; l < lampY.length; l++) {
      var glow = 0.72 + 0.28 * Math.sin(t * 3.1 + l * 1.7);
      var r = width * 0.016 + 2;
      ctx.globalAlpha = 0.30 * glow;
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.ellipse(lampY[l][0], lampY[l][1] + r, r * 2.6, r * 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = glow;
      ctx.beginPath();
      ctx.ellipse(lampY[l][0], lampY[l][1] + r, r, r * 1.25, 0, 0, Math.PI * 2);
      ctx.fill();
      /* Reflection: a short trembling dash on the water. */
      ctx.globalAlpha = 0.35 * glow;
      ctx.fillRect(lampY[l][0] - r * 0.8 + Math.sin(t * 5 + l) * 2,
        y + width * 0.055, r * 1.6, 2.2);
    }
    ctx.globalAlpha = 1;
  }

  /* Buoy channel marking the safe water into Ember Strip: alternating
     red and green buoys with blinking tops, shrinking toward the
     horizon. The landing mission flies between them. */
  function drawBuoyChannel(ctx, state, W, H, horizon) {
    var t = state.world.time;
    for (var i = 0; i < 6; i++) {
      var depth = i / 6;
      var y = horizon + 18 + Math.pow(depth, 1.5) * (H - horizon - 120);
      var spread = 40 + depth * W * 0.30;
      var s = 0.4 + depth * 1.5;
      [-1, 1].forEach(function (side) {
        var x = W / 2 + side * spread - state.plane.x * 40 * depth;
        var colour = side < 0 ? "#ff5a4e" : "#4ee88a";
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.moveTo(x - 7 * s, y);
        ctx.lineTo(x + 7 * s, y);
        ctx.lineTo(x + 3 * s, y - 12 * s);
        ctx.lineTo(x - 3 * s, y - 12 * s);
        ctx.closePath();
        ctx.fill();
        var blink = Math.sin(t * 4 + i * 1.3 + (side < 0 ? 0 : Math.PI)) > 0.3;
        ctx.globalAlpha = blink ? 0.95 : 0.25;
        ctx.beginPath();
        ctx.ellipse(x, y - 16 * s, 3.4 * s, 3.4 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.4;
        ctx.fillRect(x - 8 * s, y + 3 * s, 16 * s, 2);
        ctx.globalAlpha = 1;
      });
    }
  }

  /* The pilot logbook: one entry template per mission outcome, filled
     with the numbers the flight actually produced. The end screen and
     the courier office both read the sortie back in these words. */
  var LOGBOOK = {
    rings: "Rings {done}/{need} threaded, combo x{combo}, hull {hull}%.",
    drops: "Parcels {done}/{need} delivered, {parcels} still aboard.",
    landing: "Ember Strip reached at {speed} knots, hull {hull}%.",
    fuel: "Fuel {fuel}% on arrival; throttle discipline noted.",
    score: "Sortie score {score}; rank held: {rank}."
  };

  function logbookLine(kind, values) {
    var line = LOGBOOK[kind] || "";
    Object.keys(values || {}).forEach(function (key) {
      line = line.split("{" + key + "}").join(String(values[key]));
    });
    return line;
  }

  /* Achievements a courier can earn, checked against a finished
     sortie. Each names the feat in plain words and the test is a
     function of the plane state, so the title screen can show which
     badges are already pinned to the office wall. */
  var ACHIEVEMENTS = [
    { id: "first-ring", label: "First ring threaded",
      test: function (p) { return p.rings >= 1; } },
    { id: "ring-chain", label: "Full ring chain",
      test: function (p) { return p.rings >= 5; } },
    { id: "all-parcels", label: "Every parcel delivered",
      test: function (p) { return p.delivered >= 3; } },
    { id: "untouched", label: "Sortie without a scratch",
      test: function (p) { return p.hull >= 100; } },
    { id: "combo-five", label: "Combo x5 held",
      test: function (p) { return p.bestCombo >= 5; } },
    { id: "fuel-miser", label: "Landed with fuel to spare",
      test: function (p) { return p.fuel >= 40; } },
    { id: "storm-rider", label: "Storm landing completed",
      test: function (p) { return p.mission >= 2 && p.glide >= 100; } },
    { id: "high-score", label: "Nine thousand on one sortie",
      test: function (p) { return p.score >= 9000; } }
  ];

  function achievementsEarned(plane) {
    return ACHIEVEMENTS.filter(function (badge) {
      try { return badge.test(plane); } catch (e) { return false; }
    }).map(function (badge) { return badge.label; });
  }

  /* Callsigns the tower uses for the courier plane, rotated by sortie
     so the radio never sounds the same two evenings running. */
  var CALLSIGNS = [
    "Skypost One", "Reef Runner", "Lantern", "Ember Wing",
    "Parcel Fox", "Dusk Courier", "Tide Chaser", "Home Cay"
  ];

  function callsignForSortie(sortie) {
    return CALLSIGNS[(sortie - 1) % CALLSIGNS.length];
  }

  /* Radio lines the tower speaks at each mission change. Short,
     warm, and always naming the next heading to steer. */
  var TOWER_LINES = [
    "Skypost, wind calm over the reef. Rings are lit for you.",
    "Parcels ready at Lantern Cay. Pads are glowing, aim true.",
    "Storm over Ember Strip. Glide path lit, buoys blinking.",
    "Bright day over the Sisters. Ring chain is up.",
    "Home Cay in sight. Kettle is on, bring her in."
  ];

  function towerLine(leg) {
    return TOWER_LINES[(leg - 1) % TOWER_LINES.length];
  }

  /* Compass point names for the heading tape, sixteen points so the
     strip reads like a real instrument at any heading. */
  var COMPASS_POINTS = [
    "N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
    "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"
  ];

  function compassPoint(heading) {
    var idx = Math.round(((heading % 360) + 360) % 360 / 22.5) % 16;
    return COMPASS_POINTS[idx];
  }

  SP.archipelago = {
    BIOMES: BIOMES,
    LANDMARKS: LANDMARKS,
    BOAT_KINDS: BOAT_KINDS,
    WEATHER: WEATHER,
    CARGO: CARGO,
    biome: biome,
    biomeForSortie: biomeForSortie,
    gradient: gradient,
    drawBoat: drawBoat,
    drawFleet: drawFleet,
    drawReefs: drawReefs,
    drawContrails: drawContrails,
    ROUTE: ROUTE,
    RANKS: RANKS,
    LANDING_GRADES: LANDING_GRADES,
    LOG_LINES: LOG_LINES,
    rankForScore: rankForScore,
    landingGrade: landingGrade,
    fuelPlan: fuelPlan,
    logLine: logLine,
    HARBOURS: HARBOURS,
    drawLanternString: drawLanternString,
    drawBuoyChannel: drawBuoyChannel,
    LOGBOOK: LOGBOOK,
    ACHIEVEMENTS: ACHIEVEMENTS,
    logbookLine: logbookLine,
    achievementsEarned: achievementsEarned,
    CALLSIGNS: CALLSIGNS,
    TOWER_LINES: TOWER_LINES,
    COMPASS_POINTS: COMPASS_POINTS,
    callsignForSortie: callsignForSortie,
    towerLine: towerLine,
    compassPoint: compassPoint
  };
})(window.SKYPOST);
