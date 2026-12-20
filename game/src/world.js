// Deterministic archipelago: 6 harbor towns, 14 sky-rings, 4 storm lanes,
// plus the dense dressing (houses, palms, boats, clouds, birds) that makes
// every screenshot read as a lived-in place rather than empty sea.
import { RING_COUNT, STORM_COUNT, TOWN_COUNT, WORLD } from './config.js';

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const TOWN_NAMES = ['Kuala Senja', 'Port Lintang', 'Teluk Arang', 'Nusa Kencana', 'Banda Ria', 'Sungai Layar'];
const ROOFS = ['#b5502f', '#8f3b2c', '#c96f3b', '#7a4a35', '#a8432e', '#93502f'];
const WALLS = ['#f2e3c2', '#e8d3a8', '#f6ead2', '#dfc493', '#efe0bd', '#e5cf9f'];

export function buildWorld(seed = 20261220) {
  const rnd = makeRng(seed);
  const towns = [];
  for (let i = 0; i < TOWN_COUNT; i++) {
    const angle = (i / TOWN_COUNT) * Math.PI * 2 + rnd() * 0.5;
    const dist = i === 0 ? 0 : 1500 + rnd() * 2400;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const radius = 520 + rnd() * 260;
    const peak = 60 + rnd() * 90;
    const runwayAngle = rnd() * Math.PI;
    towns.push({
      id: i,
      name: TOWN_NAMES[i],
      x, z, radius, peak,
      runway: {
        x: x + Math.cos(runwayAngle + 1.2) * radius * 0.34,
        z: z + Math.sin(runwayAngle + 1.2) * radius * 0.34,
        angle: runwayAngle,
        length: 460,
        width: 46,
      },
      lighthouse: { x: x + radius * 0.72, z: z - radius * 0.4, h: 74 },
      mailDone: false,
    });
  }

  // Ring route snakes town to town so the course itself teaches the map.
  const rings = [];
  for (let i = 0; i < RING_COUNT; i++) {
    const a = towns[i % TOWN_COUNT];
    const b = towns[(i + 1) % TOWN_COUNT];
    const t = 0.28 + (i % 3) * 0.22;
    rings.push({
      id: i,
      x: a.x + (b.x - a.x) * t + (rnd() - 0.5) * 420,
      z: a.z + (b.z - a.z) * t + (rnd() - 0.5) * 420,
      y: 150 + rnd() * 260 + (i % 4) * 45,
      radius: 58,
      passed: false,
    });
  }

  const storms = [];
  for (let i = 0; i < STORM_COUNT; i++) {
    const angle = i * 1.72 + 0.6;
    storms.push({
      id: i,
      x: Math.cos(angle) * (1900 + i * 420),
      z: Math.sin(angle) * (1900 + i * 420),
      radius: 780 + rnd() * 260,
      windX: (rnd() - 0.5) * 26,
      windZ: (rnd() - 0.5) * 26,
      beacon: i === 1,
    });
  }

  const houses = [];
  const trees = [];
  // Keep the runway corridor clear so approaches read as runways, not rooftops.
  const nearRunway = (town, x, z) => {
    const r = town.runway;
    const dx = x - r.x;
    const dz = z - r.z;
    const along = dx * Math.sin(r.angle) + dz * Math.cos(r.angle);
    const across = dx * Math.cos(r.angle) - dz * Math.sin(r.angle);
    return Math.abs(along) < r.length / 2 + 90 && Math.abs(across) < 78;
  };
  for (const town of towns) {
    const houseCount = 170;
    for (let i = 0; i < houseCount; i++) {
      const a = rnd() * Math.PI * 2;
      const d = Math.sqrt(rnd()) * town.radius * 0.78;
      const x = town.x + Math.cos(a) * d;
      const z = town.z + Math.sin(a) * d;
      if (nearRunway(town, x, z)) continue;
      houses.push({
        x, z,
        y: groundHeight(towns, x, z),
        w: 16 + rnd() * 20,
        h: 12 + rnd() * 26,
        roof: ROOFS[(rnd() * ROOFS.length) | 0],
        wall: WALLS[(rnd() * WALLS.length) | 0],
        lit: rnd() > 0.35,
      });
    }
    for (let i = 0; i < 260; i++) {
      const a = rnd() * Math.PI * 2;
      const d = Math.sqrt(rnd()) * town.radius * 0.95;
      const x = town.x + Math.cos(a) * d;
      const z = town.z + Math.sin(a) * d;
      if (nearRunway(town, x, z)) continue;
      trees.push({ x, z, y: groundHeight(towns, x, z), h: 14 + rnd() * 22, palm: rnd() > 0.45 });
    }
  }

  const boats = [];
  for (let i = 0; i < 84; i++) {
    const a = rnd() * Math.PI * 2;
    const d = 500 + rnd() * 4200;
    boats.push({
      x: Math.cos(a) * d, z: Math.sin(a) * d,
      angle: rnd() * Math.PI * 2,
      speed: 3 + rnd() * 6,
      sail: rnd() > 0.4,
      hue: ['#f4ead2', '#d96f3c', '#3f7f8c', '#c94f42'][(rnd() * 4) | 0],
    });
  }

  const clouds = [];
  for (let i = 0; i < 110; i++) {
    clouds.push({
      x: (rnd() - 0.5) * WORLD.radius * 2.1,
      z: (rnd() - 0.5) * WORLD.radius * 2.1,
      y: 430 + rnd() * 360,
      r: 90 + rnd() * 190,
      puffs: 4 + ((rnd() * 4) | 0),
      seed: rnd() * 100,
    });
  }

  const birds = [];
  for (let i = 0; i < 42; i++) {
    birds.push({
      x: (rnd() - 0.5) * 6000, z: (rnd() - 0.5) * 6000,
      y: 120 + rnd() * 220, phase: rnd() * Math.PI * 2, speed: 9 + rnd() * 7,
    });
  }

  return { seed, towns, rings, storms, houses, trees, boats, clouds, birds };
}

// Smooth island height: a cone with a flattened town shelf near each center.
export function groundHeight(towns, x, z) {
  let best = 0;
  for (const town of towns) {
    const d = Math.hypot(x - town.x, z - town.z);
    if (d >= town.radius) continue;
    const t = 1 - d / town.radius;
    const shelf = Math.min(1, t * 2.4);
    const h = town.peak * shelf * (0.35 + 0.65 * t);
    if (h > best) best = h;
  }
  return best;
}

export function stormAt(world, x, z) {
  for (const storm of world.storms) {
    if (Math.hypot(x - storm.x, z - storm.z) < storm.radius) return storm;
  }
  return null;
}

export function nearestTown(world, x, z) {
  let best = null;
  let bestD = Infinity;
  for (const town of world.towns) {
    const d = Math.hypot(x - town.x, z - town.z);
    if (d < bestD) { bestD = d; best = town; }
  }
  return { town: best, distance: bestD };
}
