/* SKYPOST world: seeded archipelago, mission definitions, spawning, projection. */
(function (SP) {
  "use strict";

  var U = {
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    /* Deterministic RNG so every sortie (and every screenshot) is reproducible. */
    rng: function (seed) {
      var s = seed >>> 0 || 1;
      return function () {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
      };
    },
    pad3: function (n) { n = Math.round(n) % 360; if (n < 0) n += 360; return ("00" + n).slice(-3); }
  };
  SP.U = U;

  SP.MISSIONS = [
    { id: "rings",   name: "RING RUN",      need: 5, brief: "Thread 5 golden rings over the reef" },
    { id: "drops",   name: "PACKAGE DROP",  need: 3, brief: "Drop 3 parcels on the lit island pads" },
    { id: "landing", name: "STORM LANDING", need: 1, brief: "Ride the glide path onto Ember Strip" }
  ];

  /* Fixed backdrop islands: [x across sky, height, width, hueShift, volcano?] */
  SP.BACKDROP = [
    { x: 0.06, h: 0.16, w: 0.30, tone: 0, volcano: true },
    { x: 0.34, h: 0.10, w: 0.24, tone: 1, volcano: false },
    { x: 0.62, h: 0.13, w: 0.28, tone: 0, volcano: false },
    { x: 0.88, h: 0.18, w: 0.32, tone: 1, volcano: true },
    { x: 0.50, h: 0.07, w: 0.20, tone: 2, volcano: false }
  ];

  function createWorld(seed, sortie) {
    var rand = U.rng(seed * 7919 + sortie * 104729);
    var world = {
      rand: rand, sortie: sortie, time: 0, distance: 0,
      objects: [], clouds: [], particles: [], parcels: [], floaters: [],
      spawnTimer: 0.6, cloudTimer: 0, gust: 0, gustTimer: 4,
      runwayZ: 1.35 /* storm-landing runway depth, 1 = far, 0 = touchdown */
    };
    for (var i = 0; i < 26; i++) {
      world.clouds.push({
        x: rand() * 2.4 - 1.2, y: rand() * 0.42, z: 0.15 + rand() * 0.95,
        s: 0.6 + rand() * 1.15, dark: rand() < 0.22, drift: 0.004 + rand() * 0.01
      });
    }
    return world;
  }

  /* What flies toward the pilot depends on the active mission. */
  function spawnForMission(world, missionId) {
    var r = world.rand, roll = r();
    var hazardRate = missionId === "landing" ? 0.55 : 0.34;
    if (roll < hazardRate) {
      var kind = r() < 0.45 ? "balloon" : (r() < 0.62 ? "storm" : "birds");
      world.objects.push({
        kind: kind, x: r() * 1.7 - 0.85, alt: 900 + r() * 1900, z: 1.12,
        seed: r() * 10, hit: false
      });
    } else if (missionId === "rings") {
      world.objects.push({ kind: "ring", x: r() * 1.5 - 0.75, alt: 1000 + r() * 1700, z: 1.12, seed: r() * 10, hit: false });
    } else if (missionId === "drops") {
      world.objects.push({ kind: "pad", x: r() * 1.5 - 0.75, alt: 0, z: 1.12, seed: r() * 10, hit: false, dropped: false });
    } else {
      world.objects.push({ kind: "gate", x: r() * 0.9 - 0.45, alt: 850 + r() * 700, z: 1.12, seed: r() * 10, hit: false });
    }
    /* Decor islands slide past on both flanks so the sea never looks empty. */
    if (r() < 0.72) {
      world.objects.push({
        kind: "isle", x: (r() < 0.5 ? -1 : 1) * (0.95 + r() * 0.75), alt: 0,
        z: 1.15, seed: r() * 10, palms: 2 + Math.floor(r() * 4),
        lighthouse: r() < 0.3, village: r() < 0.55, hit: true
      });
    }
  }

  function updateWorld(world, plane, missionId, dt) {
    world.time += dt;
    var approach = (plane.speed / 128) * 0.085; /* depth units per second */
    world.distance += plane.speed * dt / 3600;
    world.spawnTimer -= dt;
    if (world.spawnTimer <= 0) {
      spawnForMission(world, missionId);
      world.spawnTimer = missionId === "landing" ? 1.55 : 1.9;
    }
    world.gustTimer -= dt;
    if (world.gustTimer <= 0) {
      world.gust = (world.rand() * 2 - 1) * (missionId === "landing" ? 0.55 : 0.22);
      world.gustTimer = 2.6 + world.rand() * 3;
    }
    world.gust *= Math.pow(0.55, dt);
    for (var i = world.objects.length - 1; i >= 0; i--) {
      var o = world.objects[i];
      o.z -= approach * dt * (o.kind === "isle" ? 0.82 : 1);
      if (o.kind === "birds") o.x += Math.sin(world.time * 1.7 + o.seed) * dt * 0.12;
      if (o.z < -0.16) world.objects.splice(i, 1);
    }
    world.clouds.forEach(function (c) {
      c.z -= approach * dt * 0.55;
      c.x += c.drift * dt + world.gust * dt * 0.05;
      if (c.z < 0.02) { c.z = 1.05; c.x = world.rand() * 2.4 - 1.2; c.y = world.rand() * 0.42; }
    });
    if (missionId === "landing" && world.runwayZ > 0) {
      world.runwayZ = Math.max(0, world.runwayZ - dt * 0.016 * (plane.speed / 110));
    }
    for (var p = world.particles.length - 1; p >= 0; p--) {
      var pt = world.particles[p];
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt;
      if (pt.life <= 0) world.particles.splice(p, 1);
    }
    for (var f = world.floaters.length - 1; f >= 0; f--) {
      world.floaters[f].y -= dt * 34; world.floaters[f].life -= dt;
      if (world.floaters[f].life <= 0) world.floaters.splice(f, 1);
    }
  }

  /* Perspective: z 1.12 far -> 0 at the plane. Returns screen pos + scale. */
  function project(world, plane, o, W, H) {
    var near = U.clamp(1 - o.z, 0, 1.18);
    var persp = 0.05 + Math.pow(near, 2.1) * 1.55;
    var horizon = H * 0.435;
    var sx = W * 0.5 + (o.x - plane.x * 0.82) * W * 0.40 * persp;
    var sy;
    if (o.kind === "isle" || o.kind === "pad") {
      sy = horizon + Math.pow(near, 1.7) * H * 0.52;
    } else {
      sy = horizon - (o.alt - plane.alt) / 1050 * H * 0.30 * persp + near * H * 0.10;
    }
    return { x: sx, y: sy, scale: persp, near: near, horizon: horizon };
  }

  function burst(world, x, y, colour, n, speed) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, v = (0.3 + Math.random() * 0.7) * (speed || 130);
      world.particles.push({
        x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 26,
        life: 0.45 + Math.random() * 0.55, colour: colour, r: 2 + Math.random() * 3.4
      });
    }
  }

  function floater(world, x, y, text, colour) {
    world.floaters.push({ x: x, y: y, text: text, colour: colour || "#ffd977", life: 1.35 });
  }

  SP.world = {
    createWorld: createWorld, updateWorld: updateWorld,
    project: project, burst: burst, floater: floater, spawnForMission: spawnForMission
  };
})(window.SKYPOST);
