// Monsoon Post entry point: game loop, cameras, missions wiring and the
// staged screenshot scenes (?shot=cover|cockpit|storm|landing).
import { buildWorld } from './world.js';
import { dropMail, newFlight, stepFlight } from './physics.js';
import { drawScene } from './render.js';
import { drawHud } from './hud.js';
import { FlightAudio } from './audio.js';
import { FlightInput } from './input.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

let world = buildWorld(20261220);
let state = newFlight(world);
let mode = 'chase';
let paused = false;
const audio = new FlightAudio();

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

function restart() {
  world = buildWorld(20261220);
  state = newFlight(world);
  paused = false;
  status.textContent = 'New sortie. Thread ring 1 of 14.';
}

const input = new FlightInput(canvas, {
  onKey(code) {
    audio.ensure();
    if (code === 'Space') {
      const result = dropMail(state, world);
      if (result) audio.mail();
    } else if (code === 'KeyC') {
      mode = mode === 'chase' ? 'cockpit' : 'chase';
    } else if (code === 'KeyP') {
      paused = !paused;
    } else if (code === 'KeyR') {
      restart();
    } else if (code === 'KeyM') {
      state.message = audio.toggleMute() ? 'Sound off.' : 'Sound on.';
      state.messageAt = state.time;
    }
  },
});

// Stage dense, readable scenes for the entry screenshots: real gameplay
// state, real renders, cover first.
function stageShot(name) {
  const town = world.towns[0];
  const ring = world.rings[0];
  if (name === 'cover' || name === 'cockpit') {
    state.x = ring.x - Math.sin(Math.atan2(ring.x - town.x, ring.z - town.z)) * 430;
    state.z = ring.z - Math.cos(Math.atan2(ring.x - town.x, ring.z - town.z)) * 430;
    state.y = ring.y - 14;
    state.heading = Math.atan2(ring.x - state.x, ring.z - state.z);
    state.roll = -0.32;
    state.pitch = 0.1;
    state.speed = 68;
    state.throttle = 0.78;
    state.fuel = 86;
    state.hull = 94;
    state.score = 1250;
    state.message = 'Ring 1 dead ahead over Kuala Senja — thread it clean.';
    state.messageAt = 0;
    if (name === 'cockpit') mode = 'cockpit';
  } else if (name === 'storm') {
    const storm = world.storms.find((s) => s.beacon);
    state.ringsDone = 5;
    world.rings.forEach((r, i) => { r.passed = i < 5; });
    state.x = storm.x - 360;
    state.z = storm.z - 360;
    state.y = 238;
    state.heading = Math.atan2(storm.x - state.x, storm.z - state.z);
    state.roll = 0.38;
    state.speed = 74;
    state.throttle = 0.92;
    state.fuel = 57;
    state.hull = 71;
    state.score = 3400;
    state.mailDone = 2;
    world.towns[0].mailDone = true;
    world.towns[1].mailDone = true;
    state.cargo = 4;
    state.message = 'Storm lane: hold the rescue beacon for 6 seconds.';
    state.messageAt = 0;
  } else if (name === 'landing') {
    const home = world.towns[1];
    const r = home.runway;
    state.ringsDone = 9;
    world.rings.forEach((ring2, i) => { ring2.passed = i < 9; });
    state.x = r.x - Math.sin(r.angle) * 430;
    state.z = r.z - Math.cos(r.angle) * 430;
    state.y = 104;
    state.heading = r.angle;
    state.roll = 0.08;
    state.pitch = -0.12;
    state.speed = 52;
    state.throttle = 0.38;
    state.fuel = 34;
    state.hull = 82;
    state.score = 6100;
    state.mailDone = 4;
    state.cargo = 2;
    state.message = `Final approach, ${home.name} — lit runway, gentle hands.`;
    state.messageAt = 0;
  }
  state.time = 42;
  state.messageAt = 42;
}
if (shot) stageShot(shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!paused) {
    const controls = shot
      ? { roll: state.roll * 0.92, pitch: state.pitch * 0.92, throttleUp: false, throttleDown: false }
      : input.read();
    stepFlight(state, world, controls, dt);
    for (const event of state.events || []) {
      if (event.type === 'ring') { audio.ring(); status.textContent = state.message; }
      if (event.type === 'landed') audio.landed();
      if (event.type === 'rescue') audio.rescue();
      if (event.type === 'crash') audio.crash();
      if (event.type === 'bounce') audio.bounce();
    }
    audio.update(state);
  }
  drawScene(ctx, world, state, mode, now / 1000);
  drawHud(ctx, world, state, mode, paused);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
