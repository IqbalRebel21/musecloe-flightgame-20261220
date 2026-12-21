/* SKYPOST main: game state, keyboard/mouse input, loop, screenshot compositions. */
(function (SP) {
  "use strict";
  var W = 1280, H = 720;
  var canvas = document.getElementById("game");
  if (!canvas || !canvas.getContext) { document.body.className = "no-canvas"; return; }
  var ctx = canvas.getContext("2d");

  var state = null;
  var input = {
    left: false, right: false, up: false, down: false,
    thrUp: false, thrDown: false, boost: false,
    mouseActive: false, mouseX: 0.5, mouseY: 0.5
  };

  function seedObjects(world, missionId) {
    for (var i = 0; i < 7; i++) {
      SP.world.spawnForMission(world, missionId);
      world.objects[world.objects.length - 1].z = 0.30 + i * 0.13;
      if (world.objects.length > 1) world.objects[world.objects.length - 2].z = 0.36 + i * 0.13;
    }
  }

  function newSortie(sortie, mode) {
    var world = SP.world.createWorld(20261220, sortie);
    /* Each sortie flies a different light: dusk, dawn, bright day, repeat. */
    world.biome = ["dusk", "dawn", "day"][(sortie - 1) % 3];
    state = {
      mode: mode || "title", sortie: sortie, world: world,
      plane: SP.flight.createPlane(), banner: null, elapsed: 0,
      paused: false, won: false, endReason: "", idealAlt: 1400, onPath: false,
      stallWarned: false, shot: false
    };
    seedObjects(world, "rings");
    return state;
  }

  function startFlying() {
    SP.audio.unlock();
    var sortie = state.mode === "end" && state.won ? state.sortie + 1 : state.sortie;
    newSortie(sortie, "play");
    SP.flight.banner(state, "MISSION 1 — RING RUN", SP.MISSIONS[0].brief);
  }

  /* Curated, deterministic frames for the entry screenshots (?shot=cover etc).
     The same renderer and HUD draw them; only the sortie state is posed. */
  function poseShot(name) {
    newSortie(1, name === "title" ? "title" : "play");
    state.shot = true;
    state.elapsed = 30;
    var p = state.plane, world = state.world;
    world.objects = [];
    world.time = 6.4;
    function add(kind, x, alt, z, extra) {
      var o = { kind: kind, x: x, alt: alt, z: z, seed: 2.7, hit: false, resolved: true };
      if (extra) for (var k in extra) o[k] = extra[k];
      world.objects.push(o);
    }
    world.biome = name === "volcano" ? "day" : name === "storm" ? "dawn" : "dusk";
    if (name === "cover") {
      p.bank = 0.34; p.pitch = 0.22; p.alt = 1760; p.speed = 147; p.throttle = 0.78;
      p.heading = 128; p.score = 2450; p.combo = 3; p.rings = 3; p.missionDone = 3;
      p.fuel = 78; p.hull = 92; p.parcels = 4;
      add("ring", 0.16, 1980, 0.34);
      add("ring", -0.74, 2580, 0.70);
      add("balloon", 1.00, 2280, 0.46);
      add("birds", -0.95, 2520, 0.48);
      add("isle", -1.18, 0, 0.40, { palms: 5, lighthouse: true, village: true });
      add("isle", 1.12, 0, 0.36, { palms: 5, lighthouse: false, village: true });
      add("pad", -0.88, 0, 0.68, { palms: 5, village: true });
      add("isle", 0.96, 0, 0.74, { palms: 4, lighthouse: true, village: false });
      SP.world.floater(world, 786, 202, "RING!  +330", "#ffd977");
    } else if (name === "storm") {
      p.mission = 1; p.missionDone = 1; p.delivered = 1; p.rings = 5;
      p.bank = -0.46; p.pitch = -0.12; p.alt = 1490; p.speed = 133; p.throttle = 0.66;
      p.heading = 214; p.score = 4180; p.combo = 2; p.fuel = 54; p.hull = 64; p.parcels = 4;
      add("storm", 0.48, 1850, 0.38);
      add("pad", -0.95, 0, 0.36, { palms: 5, village: true });
      add("balloon", -1.00, 2350, 0.58);
      add("birds", 0.78, 2420, 0.68);
      add("isle", 1.25, 0, 0.52, { palms: 4, lighthouse: true, village: false });
      world.parcels.push({ x: 468, y: 398, tx: 348, ty: 478, t: 0.35, hit: true });
      SP.world.floater(world, 430, 344, "PARCEL AWAY!", "#9fe8b1");
    } else if (name === "landing") {
      p.mission = 2; p.glide = 68; state.onPath = true; state.idealAlt = 1255;
      world.runwayZ = 0.42;
      p.bank = 0.10; p.pitch = -0.18; p.alt = 1260; p.speed = 104; p.throttle = 0.42;
      p.heading = 359; p.score = 5960; p.combo = 4; p.rings = 7; p.delivered = 3;
      p.fuel = 38; p.hull = 81; p.parcels = 1;
      add("gate", 0.02, 1680, 0.38);
      add("storm", -1.05, 2150, 0.55);
      add("balloon", 1.05, 2100, 0.58);
      add("birds", -0.72, 2420, 0.78);
    } else if (name === "volcano") {
      /* Bright-day photo pass: turquoise sea, green isles, ring chain ahead. */
      p.mission = 0; p.missionDone = 2; p.rings = 2; p.delivered = 0;
      p.bank = -0.30; p.pitch = 0.16; p.alt = 2120; p.speed = 158; p.throttle = 0.88;
      p.heading = 74; p.score = 1730; p.combo = 2; p.fuel = 86; p.hull = 100; p.parcels = 5;
      add("ring", -0.10, 2280, 0.36);
      add("ring", 0.55, 2520, 0.62);
      add("ring", -0.62, 2760, 0.84);
      add("balloon", 1.05, 2460, 0.50);
      add("birds", -1.02, 2680, 0.55);
      add("isle", -1.22, 0, 0.38, { palms: 6, lighthouse: true, village: true });
      add("isle", 1.18, 0, 0.34, { palms: 6, lighthouse: false, village: true });
      add("pad", 0.92, 0, 0.66, { palms: 5, village: true });
      SP.world.floater(world, 700, 196, "RING!  +290", "#0b6b8c");
    } else if (name === "end") {
      state.mode = "end"; state.won = true;
      state.endReason = "Touchdown on Ember Strip. Every parcel home before dark.";
      p.mission = 2; p.score = 8920; p.rings = 7; p.delivered = 3; p.bestCombo = 5;
      p.hull = 81; p.fuel = 38; p.bank = 0.06; p.alt = 900; p.speed = 88;
      p.parcels = 1; p.glide = 100; state.onPath = true;
      world.runwayZ = 0.30;
      add("isle", -1.15, 0, 0.45, { palms: 5, lighthouse: true, village: true });
      add("pad", 1.05, 0, 0.40, { palms: 4, village: true });
    } else { /* title */
      p.bank = 0.20; p.pitch = 0.10; p.alt = 1850; p.speed = 126; p.throttle = 0.64;
      add("ring", 0.42, 2280, 0.46);
      add("balloon", -0.92, 2320, 0.52);
      add("birds", 1.02, 2620, 0.58);
      add("isle", -1.20, 0, 0.42, { palms: 5, lighthouse: true, village: true });
      add("pad", 1.18, 0, 0.34, { palms: 4, village: true });
    }
  }

  var shot = new URLSearchParams(window.location.search).get("shot");
  if (shot) poseShot(shot); else newSortie(1, "title");

  var keyMap = {
    ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
    ArrowUp: "up", ArrowDown: "down",
    KeyW: "thrUp", KeyS: "thrDown", ShiftLeft: "boost", ShiftRight: "boost"
  };
  window.addEventListener("keydown", function (e) {
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].indexOf(e.code) >= 0) e.preventDefault();
    if (keyMap[e.code]) {
      input[keyMap[e.code]] = true;
      if (["left", "right", "up", "down"].indexOf(keyMap[e.code]) >= 0) input.mouseActive = false;
    }
    if (e.repeat) return;
    SP.audio.unlock();
    if (e.code === "Enter" && state.mode !== "play") startFlying();
    else if (e.code === "Space") {
      if (state.mode === "play" && !state.paused) SP.flight.dropParcel(state, W, H);
      else if (state.mode !== "play") startFlying();
    }
    else if (e.code === "KeyP" && state.mode === "play") state.paused = !state.paused;
    else if (e.code === "KeyM") SP.audio.toggleMute();
    else if (e.code === "KeyR" && state.mode === "play") startFlying();
  });
  window.addEventListener("keyup", function (e) {
    if (keyMap[e.code]) input[keyMap[e.code]] = false;
  });
  canvas.addEventListener("mousemove", function (e) {
    var rect = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - rect.left) / rect.width;
    input.mouseY = (e.clientY - rect.top) / rect.height;
    if (state.mode === "play") input.mouseActive = true;
  });
  canvas.addEventListener("mousedown", function () {
    SP.audio.unlock();
    if (state.mode !== "play") startFlying();
    else if (!state.paused) SP.flight.dropParcel(state, W, H);
  });

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    if (state.shot) {
      state.world.time += dt * 0.35; /* sparkle and prop life, composition held */
      state.plane.prop += dt * 9;
    } else if (state.mode === "play" && !state.paused) {
      state.elapsed += dt;
      SP.world.updateWorld(state.world, state.plane, SP.MISSIONS[state.plane.mission].id, dt);
      SP.flight.updateFlight(state, input, dt, W, H);
    } else {
      state.world.time += dt;
      state.plane.prop += dt * 5;
      state.plane.bank = Math.sin(state.world.time * 0.45) * 0.16;
      SP.audio.setFlight(0, 0, false);
    }
    SP.render.drawScene(ctx, state, W, H);
    SP.hud.drawHud(ctx, state, W, H);
    window.requestAnimationFrame(frame);
  }
  window.requestAnimationFrame(frame);

  /* Small handle for local play-testing in the console. */
  window.SKYPOST_STATE = function () { return state; };
})(window.SKYPOST);
