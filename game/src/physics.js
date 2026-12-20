// Flight model: throttle/turn discipline, stall, storm wind, fuel, hull,
// ring threading, mail drops and runway landings. Pure step function so the
// logic tests can fly the plane without a browser.
import { PLANE, WORLD } from './config.js';
import { groundHeight, stormAt } from './world.js';

export function newFlight(world) {
  const home = world.towns[0];
  const first = world.rings[0];
  return {
    x: home.x - 620,
    z: home.z - 620,
    y: WORLD.startAltitude,
    heading: Math.atan2(first.x - (home.x - 620), first.z - (home.z - 620)),
    pitch: 0,
    roll: 0,
    speed: WORLD.startSpeed,
    throttle: 0.62,
    verticalSpeed: 0,
    fuel: PLANE.fuelCapacity,
    hull: PLANE.hullMax,
    cargo: 6,
    score: 0,
    ringsDone: 0,
    mailDone: 0,
    rescueHeld: 0,
    rescueDone: false,
    landed: false,
    crashed: false,
    stalled: false,
    inStorm: false,
    time: 0,
    mailTimer: 480,
    message: 'Thread ring 1 — follow the amber arrow.',
    messageAt: 0,
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function stepFlight(state, world, input, dt) {
  if (state.crashed) return state;
  const events = [];
  state.time += dt;
  state.mailTimer = Math.max(0, state.mailTimer - dt);

  if (input.throttleUp) state.throttle = clamp(state.throttle + dt * 0.55, 0, 1);
  if (input.throttleDown) state.throttle = clamp(state.throttle - dt * 0.55, 0, 1);
  if (state.fuel <= 0) state.throttle = 0;

  const targetRoll = clamp((input.roll || 0), -1, 1) * PLANE.maxRoll;
  state.roll += (targetRoll - state.roll) * Math.min(1, dt * 4.2);
  const targetPitch = clamp((input.pitch || 0), -1, 1) * PLANE.maxPitch;
  state.pitch += (targetPitch - state.pitch) * Math.min(1, dt * 3.4);

  // Speed chases throttle, trading height for pace in a dive.
  const thrustSpeed = PLANE.minSpeed + state.throttle * (PLANE.maxSpeed - PLANE.minSpeed);
  const gravityTrade = -Math.sin(state.pitch) * 34;
  state.speed += ((thrustSpeed + gravityTrade) - state.speed) * Math.min(1, dt * 0.85);
  state.speed = clamp(state.speed, 8, PLANE.maxSpeed + 18);

  state.stalled = state.speed < PLANE.stallSpeed;
  const authority = clamp(state.speed / PLANE.cruiseSpeed, 0.25, 1.25);
  state.heading = wrapAngle(state.heading + Math.sin(state.roll) * PLANE.turnRate * authority * dt);

  const lift = state.stalled ? -17 : Math.sin(state.pitch) * PLANE.climbRate * authority;
  state.verticalSpeed += (lift - state.verticalSpeed) * Math.min(1, dt * 2.6);

  const storm = stormAt(world, state.x, state.z);
  state.inStorm = Boolean(storm);
  const gust = storm ? Math.sin(state.time * 2.7) * 7 : 0;
  const windX = storm ? storm.windX + gust : 0;
  const windZ = storm ? storm.windZ + Math.cos(state.time * 2.1) * 6 : 0;
  if (storm) {
    state.roll += Math.sin(state.time * 5.3) * dt * 0.55;
    state.hull = Math.max(0, state.hull - dt * 0.55);
  }

  state.x += (Math.sin(state.heading) * state.speed + windX) * dt;
  state.z += (Math.cos(state.heading) * state.speed + windZ) * dt;
  state.y += state.verticalSpeed * dt;
  state.y = Math.min(state.y, 980);

  const burn = PLANE.fuelBurnCruise * (0.35 + state.throttle * 1.25) * (storm ? 1.25 : 1);
  state.fuel = Math.max(0, state.fuel - burn * dt);

  // Ring threading: only the next ring counts, in order.
  const ring = world.rings[state.ringsDone];
  if (ring) {
    const d = Math.hypot(state.x - ring.x, state.y - ring.y, state.z - ring.z);
    if (d < ring.radius) {
      ring.passed = true;
      state.ringsDone += 1;
      state.score += 250 + Math.round(state.speed);
      state.fuel = Math.min(PLANE.fuelCapacity, state.fuel + 4);
      events.push({ type: 'ring', index: state.ringsDone });
      state.message = state.ringsDone >= world.rings.length
        ? 'All 14 rings threaded. Land at any lit runway to bank the sortie.'
        : `Ring ${state.ringsDone} of 14 clean. Next ring ahead.`;
      state.messageAt = state.time;
    }
  }

  // Storm rescue beacon: hold inside the marked storm lane.
  const beaconStorm = world.storms.find((s) => s.beacon);
  if (beaconStorm && !state.rescueDone) {
    const d = Math.hypot(state.x - beaconStorm.x, state.z - beaconStorm.z);
    if (d < 260 && state.y > 90 && state.y < 460) {
      state.rescueHeld += dt;
      if (state.rescueHeld >= 6) {
        state.rescueDone = true;
        state.score += 900;
        events.push({ type: 'rescue' });
        state.message = 'Rescue beacon held. The fishing fleet has your signal.';
        state.messageAt = state.time;
      }
    } else {
      state.rescueHeld = Math.max(0, state.rescueHeld - dt * 0.7);
    }
  }

  // Ground contact: runway landing, rough splash, or crash.
  const ground = groundHeight(world.towns, state.x, state.z);
  const floor = Math.max(ground, 0);
  if (state.y <= floor + 6) {
    const landing = checkLanding(state, world);
    if (landing.ok) {
      state.y = floor + 6;
      state.landed = true;
      state.speed = Math.max(0, state.speed - dt * 30);
      state.verticalSpeed = 0;
      if (state.bankedAt !== landing.town.name || state.time - (state.bankedTime || -99) > 20) {
        state.bankedAt = landing.town.name;
        state.bankedTime = state.time;
        state.fuel = PLANE.fuelCapacity;
        state.hull = Math.min(PLANE.hullMax, state.hull + 45);
        state.cargo = 6;
        state.score += 500;
        events.push({ type: 'landed', town: landing.town.name });
        state.message = `Down safe at ${landing.town.name}. Refuelled, repaired, mail reloaded.`;
        state.messageAt = state.time;
      }
      if (input.throttleUp && state.speed > 34) {
        state.landed = false;
        state.y = floor + 26;
        state.message = 'Airborne again. The route is yours.';
        state.messageAt = state.time;
      }
    } else if (state.verticalSpeed < -19 || state.speed > 78 || Math.abs(state.roll) > 0.72) {
      state.crashed = true;
      state.hull = 0;
      events.push({ type: 'crash' });
      state.message = 'Hard arrival. Press R to fly the sortie again.';
      state.messageAt = state.time;
    } else {
      state.y = floor + 6;
      state.verticalSpeed = Math.abs(state.verticalSpeed) * 0.35;
      state.hull = Math.max(0, state.hull - 9);
      state.speed *= 0.72;
      events.push({ type: 'bounce' });
      state.message = 'Rough touch. Climb away and line up a lit runway.';
      state.messageAt = state.time;
    }
  } else {
    state.landed = false;
  }

  if (state.hull <= 0 && !state.crashed) {
    state.crashed = true;
    events.push({ type: 'crash' });
    state.message = 'Hull gone in the storm. Press R to fly again.';
    state.messageAt = state.time;
  }

  state.events = events;
  return state;
}

export function checkLanding(state, world) {
  for (const town of world.towns) {
    const r = town.runway;
    const dx = state.x - r.x;
    const dz = state.z - r.z;
    const along = dx * Math.sin(r.angle) + dz * Math.cos(r.angle);
    const across = dx * Math.cos(r.angle) - dz * Math.sin(r.angle);
    const aligned = Math.abs(wrapAngle(state.heading - r.angle)) < 0.42
      || Math.abs(wrapAngle(state.heading - r.angle - Math.PI)) < 0.42;
    if (Math.abs(along) < r.length / 2 && Math.abs(across) < r.width
      && state.verticalSpeed > -13 && state.speed < 74 && aligned) {
      return { ok: true, town };
    }
  }
  return { ok: false };
}

export function dropMail(state, world) {
  if (state.cargo <= 0) {
    state.message = 'Mail hold empty. Land at a harbor town to reload.';
    state.messageAt = state.time;
    return null;
  }
  state.cargo -= 1;
  let best = null;
  let bestD = Infinity;
  for (const town of world.towns) {
    const d = Math.hypot(state.x - town.x, state.z - town.z);
    if (d < bestD) { bestD = d; best = town; }
  }
  if (best && bestD < best.radius * 0.85 && !best.mailDone) {
    best.mailDone = true;
    state.mailDone += 1;
    state.score += 400;
    state.message = `Mail away over ${best.name}. ${state.mailDone} of 6 towns served.`;
    state.messageAt = state.time;
    return { type: 'mail', town: best.name };
  }
  state.message = best && best.mailDone
    ? `${best.name} already has its mail. Save the sacks.`
    : 'Sack away over open water. Drop above a harbor town.';
  state.messageAt = state.time;
  return { type: 'mail-miss' };
}

export function bearingTo(state, x, z) {
  return wrapAngle(Math.atan2(x - state.x, z - state.z) - state.heading);
}

export function headingDegrees(state) {
  const deg = (state.heading * 180) / Math.PI;
  return ((deg % 360) + 360) % 360;
}
