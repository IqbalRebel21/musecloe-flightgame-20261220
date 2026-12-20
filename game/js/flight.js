/* SKYPOST flight: throttle/turn/stall discipline, missions, fuel, hull, scoring. */
(function (SP) {
  "use strict";
  var U = SP.U;

  function createPlane() {
    return {
      x: 0, alt: 1750, speed: 118, heading: 128, bank: 0, pitch: 0,
      throttle: 0.62, fuel: 100, hull: 100, score: 0, combo: 0, bestCombo: 0,
      parcels: 6, rings: 0, delivered: 0, hits: 0,
      mission: 0, missionDone: 0, glide: 0,
      shake: 0, flash: 0, invuln: 0, stall: false, dropCooldown: 0, prop: 0
    };
  }

  function banner(state, text, sub) {
    state.banner = { text: text, sub: sub || "", t: 2.6 };
  }

  function damage(state, amount, label, sx, sy) {
    var p = state.plane;
    if (p.invuln > 0) return;
    p.hull = Math.max(0, p.hull - amount);
    p.combo = 0; p.invuln = 1.1; p.shake = 1; p.flash = 0.55; p.hits++;
    SP.audio.thud();
    SP.world.burst(state.world, sx || 640, sy || 400, "#ffb15e", 22, 170);
    SP.world.floater(state.world, sx || 640, (sy || 400) - 46, label + "  -" + amount + " HULL", "#ff9d7a");
    if (p.hull <= 0) endSortie(state, false, "The little courier ditched in the lagoon.");
  }

  function endSortie(state, won, reason) {
    state.mode = "end";
    state.won = won;
    state.endReason = reason;
    state.plane.score += won ? Math.round(state.plane.fuel * 4 + state.plane.hull * 6) : 0;
    SP.audio.setFlight(0, 0, false);
    if (won) SP.audio.fanfare();
  }

  function completeMission(state) {
    var p = state.plane, done = SP.MISSIONS[p.mission];
    p.score += 600 + p.mission * 250;
    if (p.mission >= SP.MISSIONS.length - 1) {
      endSortie(state, true, "Touchdown on Ember Strip. Every parcel home before dark.");
      return;
    }
    p.mission++; p.missionDone = 0; p.glide = 0;
    p.fuel = Math.min(100, p.fuel + 26);
    p.hull = Math.min(100, p.hull + 14);
    p.parcels = Math.max(p.parcels, 5);
    state.world.runwayZ = 1.35;
    banner(state, done.name + " COMPLETE", "Next: " + SP.MISSIONS[p.mission].brief + "   (+fuel, +hull)");
    SP.audio.delivered();
  }

  function award(state, base, label, sx, sy) {
    var p = state.plane;
    p.combo++; p.bestCombo = Math.max(p.bestCombo, p.combo);
    var points = base + (p.combo - 1) * 40;
    p.score += points;
    SP.world.floater(state.world, sx, sy - 54, label + "  +" + points, "#ffd977");
    return points;
  }

  /* Objects resolve as they sweep past the plane (z crosses ~0). */
  function resolveObjects(state, W, H) {
    var p = state.plane, world = state.world;
    world.objects.forEach(function (o) {
      if (o.resolved || o.z > 0.035 || o.kind === "isle") return;
      o.resolved = true;
      var pr = SP.world.project(world, p, o, W, H);
      var dx = o.x - p.x, dAlt = (o.alt - p.alt) / 1050;
      var dist = Math.sqrt(dx * dx + dAlt * dAlt);
      if (o.kind === "ring" || o.kind === "gate") {
        if (dist < (o.kind === "ring" ? 0.36 : 0.30)) {
          o.hit = true; p.rings++;
          if (SP.MISSIONS[p.mission].id === "rings" && o.kind === "ring") p.missionDone++;
          p.fuel = Math.min(100, p.fuel + 2.5);
          award(state, o.kind === "ring" ? 250 : 180, o.kind === "ring" ? "RING!" : "GLIDE GATE!", 640, 300);
          SP.world.burst(world, 640, 330, "#ffd977", 30, 210);
          SP.audio.ring(p.combo);
          if (SP.MISSIONS[p.mission].id !== "landing" && p.missionDone >= SP.MISSIONS[p.mission].need) completeMission(state);
        } else {
          p.combo = 0;
          SP.world.floater(world, pr.x, Math.max(150, pr.y - 40), "MISSED", "#cfe3ff");
        }
      } else if (o.kind === "balloon") {
        if (dist < 0.30) damage(state, 16, "BALLOON STRIKE!", pr.x, pr.y);
      } else if (o.kind === "storm") {
        if (dist < 0.44) { damage(state, 12, "STORM CELL!", pr.x, pr.y); p.alt = Math.max(420, p.alt - 260); }
      } else if (o.kind === "birds") {
        if (dist < 0.34) damage(state, 8, "BIRD STRIKE!", pr.x, pr.y);
      } else if (o.kind === "pad" && !o.dropped) {
        p.combo = 0;
        SP.world.floater(world, pr.x, pr.y - 70, "PAD MISSED — SPACE TO DROP", "#cfe3ff");
      }
    });
  }

  function dropParcel(state, W, H) {
    var p = state.plane, world = state.world;
    if (state.mode !== "play" || p.dropCooldown > 0) return;
    if (p.parcels <= 0) { banner(state, "NO PARCELS LEFT", "Finish the run on rings and nerve."); return; }
    p.parcels--; p.dropCooldown = 0.55;
    SP.audio.drop();
    var best = null;
    world.objects.forEach(function (o) {
      if (o.kind === "pad" && !o.dropped && o.z > 0.02 && o.z < 0.46) {
        if (!best || o.z < best.z) best = o;
      }
    });
    if (!best) {
      world.parcels.push({ x: W / 2, y: H * 0.62, vx: 0, vy: 60, t: 0, hit: false });
      SP.world.floater(world, W / 2, H * 0.52, "PARCEL AWAY… no pad below", "#cfe3ff");
      return;
    }
    best.dropped = true; best.resolved = true;
    var pr = SP.world.project(world, p, best, W, H);
    var align = Math.abs(best.x - p.x);
    var tooHigh = p.alt > 2250;
    world.parcels.push({ x: W / 2, y: H * 0.62, tx: pr.x, ty: pr.y - 18, t: 0, hit: align < 0.44 && !tooHigh });
    if (align < 0.44 && !tooHigh) {
      var bullseye = align < 0.16;
      p.delivered++;
      if (SP.MISSIONS[p.mission].id === "drops") p.missionDone++;
      award(state, bullseye ? 520 : 340, bullseye ? "BULLSEYE DELIVERY!" : "DELIVERED!", pr.x, pr.y - 30);
      SP.world.burst(world, pr.x, pr.y - 24, "#9fe8b1", 26, 160);
      SP.audio.delivered();
      if (SP.MISSIONS[p.mission].id === "drops" && p.missionDone >= SP.MISSIONS[p.mission].need) completeMission(state);
    } else {
      p.combo = 0;
      SP.world.floater(world, pr.x, pr.y - 84, tooHigh ? "TOO HIGH — DIVE BELOW 2,250 FT" : "SPLASH! OFF THE PAD", "#ffb15e");
      SP.world.burst(world, pr.x, pr.y - 10, "#bfe6ff", 18, 120);
    }
  }

  function updateFlight(state, input, dt, W, H) {
    var p = state.plane, world = state.world;
    if (input.thrUp) p.throttle = U.clamp(p.throttle + dt * 0.55, 0, 1);
    if (input.thrDown) p.throttle = U.clamp(p.throttle - dt * 0.55, 0, 1);

    var bankTarget = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    var pitchTarget = (input.up ? 1 : 0) - (input.down ? 1 : 0);
    if (input.mouseActive) {
      bankTarget = U.clamp((input.mouseX - 0.5) * 2.6, -1, 1);
      pitchTarget = U.clamp((0.52 - input.mouseY) * 2.6, -1, 1);
    }
    p.bank = U.lerp(p.bank, bankTarget, 1 - Math.pow(0.0015, dt));
    p.pitch = U.lerp(p.pitch, pitchTarget, 1 - Math.pow(0.004, dt));

    var targetSpeed = 52 + p.throttle * 118 + (input.boost ? 26 : 0) - p.pitch * 17;
    p.speed = U.lerp(p.speed, targetSpeed, 1 - Math.pow(0.08, dt));
    p.stall = p.speed < 70;
    if (p.stall) {
      p.alt -= dt * 330;
      if (!state.stallWarned) { SP.audio.warn(); state.stallWarned = true; }
    } else state.stallWarned = false;

    p.x = U.clamp(p.x + (p.bank * 0.62 + world.gust * 0.30) * dt * (p.speed / 118), -1.25, 1.25);
    p.heading = (p.heading + p.bank * dt * 24 + 360) % 360;
    p.alt = U.clamp(p.alt + p.pitch * dt * (240 + p.speed * 2.1), 330, 3450);
    if (p.alt <= 345 && p.pitch < -0.25) {
      p.alt = 520; p.pitch = 0.25;
      damage(state, 14, "WAVE TOP!", W / 2, H * 0.66);
    }

    p.fuel -= dt * (0.34 + p.throttle * 0.62 + (input.boost ? 0.5 : 0));
    if (p.fuel <= 0) { p.fuel = 0; endSortie(state, false, "Tanks dry over the reef — a long glide to the shallows."); return; }

    p.prop += dt * (6 + p.throttle * 46);
    p.shake = Math.max(0, p.shake - dt * 1.7);
    p.flash = Math.max(0, p.flash - dt * 1.4);
    p.invuln = Math.max(0, p.invuln - dt);
    p.dropCooldown = Math.max(0, p.dropCooldown - dt);
    if (state.banner) { state.banner.t -= dt; if (state.banner.t <= 0) state.banner = null; }

    /* Exhaust + wingtip vapour make speed readable in a still frame. */
    if (Math.random() < 0.85) {
      world.particles.push({
        x: W / 2 - 150 - p.bank * 30, y: H * 0.615, vx: -26 - p.bank * 40, vy: 66,
        life: 0.5, colour: "rgba(255,240,220,0.55)", r: 3.2
      });
      world.particles.push({
        x: W / 2 + 150 - p.bank * 30, y: H * 0.615, vx: 26 - p.bank * 40, vy: 66,
        life: 0.5, colour: "rgba(255,240,220,0.55)", r: 3.2
      });
    }

    /* Falling parcels arc toward their pad. */
    for (var i = world.parcels.length - 1; i >= 0; i--) {
      var parcel = world.parcels[i];
      parcel.t += dt * 1.5;
      if (parcel.tx !== undefined) {
        parcel.x = U.lerp(W / 2, parcel.tx, parcel.t);
        parcel.y = U.lerp(H * 0.62, parcel.ty, parcel.t * parcel.t);
      } else { parcel.y += dt * 260; parcel.x += p.bank * dt * 90; }
      if (parcel.t >= 1) world.parcels.splice(i, 1);
    }

    resolveObjects(state, W, H);

    if (SP.MISSIONS[p.mission].id === "landing" && state.mode === "play") {
      var idealAlt = 520 + world.runwayZ * 1750;
      var onPath = Math.abs(p.x) < 0.38 && Math.abs(p.alt - idealAlt) < 460 && p.speed < 158;
      p.glide = U.clamp(p.glide + (onPath ? dt * 8.5 : -dt * 3.2), 0, 100);
      state.idealAlt = idealAlt; state.onPath = onPath;
      if (world.runwayZ <= 0.02) {
        if (p.glide >= 52 && Math.abs(p.x) < 0.55) {
          p.missionDone = 1;
          completeMission(state);
        } else {
          damage(state, 18, "HARD ARRIVAL — GO AROUND!", W / 2, H * 0.6);
          if (state.mode === "play") { world.runwayZ = 0.85; p.glide = Math.max(0, p.glide - 30); p.alt = Math.max(p.alt, 1300); }
        }
      }
    }
    SP.audio.setFlight(p.throttle, p.speed, state.mode === "play");
  }

  SP.flight = {
    createPlane: createPlane, updateFlight: updateFlight,
    dropParcel: dropParcel, banner: banner, damage: damage, endSortie: endSortie
  };
})(window.SKYPOST);
