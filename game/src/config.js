// Monsoon Post — shared tuning for the archipelago mail run.
export const GAME_TITLE = 'Monsoon Post';
export const RING_COUNT = 14;
export const TOWN_COUNT = 6;
export const STORM_COUNT = 4;
export const HUD_INSTRUMENTS = 9;

export const WORLD = {
  radius: 5200,
  seaLevel: 0,
  cloudBase: 620,
  startAltitude: 210,
  startSpeed: 58,
};

export const PLANE = {
  minSpeed: 24,
  stallSpeed: 31,
  cruiseSpeed: 62,
  maxSpeed: 96,
  maxPitch: 0.52,
  maxRoll: 1.05,
  turnRate: 0.62,
  climbRate: 26,
  fuelCapacity: 100,
  fuelBurnCruise: 0.55,
  hullMax: 100,
};

export const MISSIONS = [
  { id: 'rings', name: 'Ring Route', goal: 'Thread all 14 sky-rings in order before the mail timer ends.' },
  { id: 'mail', name: 'Harbor Mail', goal: 'Drop mail sacks over the marked harbor towns (Space above a town).' },
  { id: 'storm', name: 'Storm Rescue', goal: 'Reach the rescue beacon inside a storm lane and hold it for 6 seconds.' },
  { id: 'land', name: 'Safe Harbor', goal: 'Land gently on any lit runway to refuel, repair and bank the sortie.' },
];

export const CONTROLS = [
  ['A / D or ← / →', 'bank and turn'],
  ['W / S or ↑ / ↓', 'climb and dive'],
  ['Shift / Ctrl', 'throttle up / down'],
  ['Mouse', 'gentle steer toward pointer'],
  ['Space', 'drop mail sack'],
  ['C', 'chase / cockpit camera'],
  ['P', 'pause'],
  ['R', 'restart sortie'],
  ['M', 'mute sound'],
];
