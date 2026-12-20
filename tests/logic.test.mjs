// Logic tests: fly the model headlessly — counts, ring threading, stall,
// storm wind, mail drop, runway landing, fuel burn.
import assert from 'node:assert/strict';
import { buildWorld, groundHeight } from '../game/src/world.js';
import { checkLanding, dropMail, newFlight, stepFlight } from '../game/src/physics.js';

const world = buildWorld(20261220);
assert.equal(world.rings.length, 14, '14 sky-rings');
assert.equal(world.towns.length, 6, '6 harbor towns');
assert.equal(world.storms.length, 4, '4 storm lanes');
assert.ok(world.houses.length >= 800, `dense towns: ${world.houses.length} houses`);
assert.ok(world.trees.length >= 1400, `dense trees: ${world.trees.length}`);
assert.ok(world.boats.length >= 60, 'boats on the water');
assert.equal(buildWorld(20261220).rings[3].x, world.rings[3].x, 'world is deterministic');

const idle = { roll: 0, pitch: 0, throttleUp: false, throttleDown: false };

// Ring threading in order.
{
  const w = buildWorld(20261220);
  const s = newFlight(w);
  const ring = w.rings[0];
  s.x = ring.x; s.z = ring.z; s.y = ring.y;
  stepFlight(s, w, idle, 0.016);
  assert.equal(s.ringsDone, 1, 'ring 1 threaded');
  assert.ok(s.score > 0, 'ring scores');
}

// Stall sinks, throttle climbs.
{
  const w = buildWorld(20261220);
  const s = newFlight(w);
  s.speed = 20; s.throttle = 0; s.y = 400;
  for (let i = 0; i < 90; i++) stepFlight(s, w, idle, 1 / 60);
  assert.ok(s.stalled || s.verticalSpeed < 0, 'slow flight stalls and sinks');
  const s2 = newFlight(w);
  s2.y = 300;
  for (let i = 0; i < 240; i++) stepFlight(s2, w, { ...idle, pitch: 0.7, throttleUp: true }, 1 / 60);
  assert.ok(s2.y > 300, `climb works: ${Math.round(s2.y)}`);
  assert.ok(s2.fuel < 100, 'fuel burns');
}

// Storm lane pushes and wears the hull.
{
  const w = buildWorld(20261220);
  const s = newFlight(w);
  const storm = w.storms[0];
  s.x = storm.x; s.z = storm.z; s.y = 300;
  const hullBefore = s.hull;
  for (let i = 0; i < 120; i++) stepFlight(s, w, idle, 1 / 60);
  assert.ok(s.inStorm, 'storm detected');
  assert.ok(s.hull < hullBefore, 'storm wears hull');
}

// Mail drop over a town.
{
  const w = buildWorld(20261220);
  const s = newFlight(w);
  s.x = w.towns[2].x; s.z = w.towns[2].z; s.y = 260;
  const result = dropMail(s, w);
  assert.equal(result.type, 'mail');
  assert.equal(s.mailDone, 1);
  assert.equal(s.cargo, 5);
}

// Gentle aligned runway arrival lands and refuels; a dive crashes.
{
  const w = buildWorld(20261220);
  const s = newFlight(w);
  const r = w.towns[1].runway;
  s.x = r.x; s.z = r.z;
  s.y = groundHeight(w.towns, r.x, r.z) + 5;
  s.heading = r.angle; s.speed = 46; s.verticalSpeed = -4; s.fuel = 20;
  assert.ok(checkLanding(s, w).ok, 'landing geometry accepts');
  stepFlight(s, w, idle, 0.016);
  assert.ok(s.landed, 'landed');
  assert.equal(s.fuel, 100, 'refuelled on landing');

  const s2 = newFlight(w);
  s2.x = w.towns[1].x; s2.z = w.towns[1].z; s2.y = 8;
  s2.verticalSpeed = -40; s2.speed = 90;
  stepFlight(s2, w, idle, 0.016);
  assert.ok(s2.crashed, 'hard dive crashes');
}

// Rescue beacon hold.
{
  const w = buildWorld(20261220);
  const s = newFlight(w);
  const storm = w.storms.find((x) => x.beacon);
  s.x = storm.x; s.z = storm.z; s.y = 260; s.speed = 30; s.throttle = 0.2;
  for (let i = 0; i < 60 * 14 && !s.rescueDone; i++) {
    s.x = storm.x + Math.sin(i / 40) * 90;
    s.z = storm.z + Math.cos(i / 40) * 90;
    stepFlight(s, w, idle, 1 / 60);
  }
  assert.ok(s.rescueDone, 'rescue beacon held');
}

console.log('logic tests: all passed (14 rings, 6 towns, 4 storms, stall, mail, landing, rescue)');
