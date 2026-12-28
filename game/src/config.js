// FROSTLINE — Aurora Curling Club. Sheet geometry, teams and tuning in one place.
// World units are stylised metres: the sheet is compressed lengthwise so the
// whole playing surface, hack to back line, reads clearly from above.

export const SHEET = {
  length: 30,            // x runs 0..30, hack on the left, house on the right
  halfWidth: 4.5,        // y runs -4.5..4.5, centre line is y = 0
  hackX: 2.1,            // where every stone is delivered from
  hogLineX: 9.0,         // a thrown stone must cross this fully or it is removed
  teeX: 25.2,            // centre of the house (the button sits here)
  backLineX: 28.35,      // stones fully past this are out of play
  houseRadius: 2.7,      // outer (12-foot) ring
  stoneRadius: 0.34,
  stonesPerTeam: 8,
};

export const RINGS = [
  { radius: 2.7, fill: '#2e6fb7', name: '12-foot' },
  { radius: 1.8, fill: '#eef4f8', name: '8-foot' },
  { radius: 0.9, fill: '#c73e4e', name: '4-foot' },
  { radius: 0.3, fill: '#eef4f8', name: 'button' },
];

export const TEAMS = [
  {
    id: 0, name: 'AURORA', short: 'AUR', handle: '#19b8a6', handleDark: '#0d7a6e',
    glow: 'rgba(25,184,166,0.55)', skip: 'Skip Mara Venn',
  },
  {
    id: 1, name: 'EMBER', short: 'EMB', handle: '#f06423', handleDark: '#a63d0e',
    glow: 'rgba(240,100,35,0.55)', skip: 'Skip Ilya Brandt',
  },
];

export const PHYSICS = {
  friction: 0.52,        // ice deceleration, units per second squared
  curl: 0.34,            // peak sideways acceleration from a full turn
  restitution: 0.94,     // stone-on-stone bounciness (granite is lively)
  sweepFrictionCut: 0.38, // sweeping in front of a stone eases friction by this share
  sweepCurlCut: 0.55,    // ... and holds the line straighter by this share
  stopSpeed: 0.035,
  maxPower: 8.6,         // hardest take-out weight the delivery can throw
  minPower: 2.6,         // softest guard weight
};

export const DIFFICULTIES = {
  club:     { label: 'Club',     aimNoise: 0.030, powerNoise: 0.045, candidates: 'basic' },
  pro:      { label: 'Pro',      aimNoise: 0.016, powerNoise: 0.024, candidates: 'full' },
  champion: { label: 'Champion', aimNoise: 0.007, powerNoise: 0.011, candidates: 'full' },
};

// Deterministic speckle so the ice looks identical on every load.
export function seededRandom(seed) {
  let state = seed >>> 0 || 1;
  return function next() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
export const otherTeam = (team) => 1 - team;
