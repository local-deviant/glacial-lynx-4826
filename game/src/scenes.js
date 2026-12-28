// Preset scenes: the attract position behind the menu, and the staged
// mid-end positions used to photograph the game for its screenshots.
// Every stone here is placed by the game's own code and drawn by the
// game's own renderer — these are real frames, not mock-ups.

import { SHEET } from './config.js';
import { makeStone } from './physics.js';
import { countEnd } from './rules.js';

function placed(team, x, y, angle = 0.4) {
  const stone = makeStone(team, x, y);
  stone.angle = angle;
  return stone;
}

// A busy fourth end: guards up, both colours in the house, Aurora's
// draw running behind cover with the brushes down and the trail polished.
export function coverScene() {
  const stones = [
    placed(0, 20.7, 0.15, 0.9),          // Aurora centre guard
    placed(1, 21.9, -1.55, 2.1),         // Ember corner guard
    placed(0, 24.55, 0.62, 1.4),         // Aurora counting, top of the house
    placed(1, 25.05, -0.28, 0.2),        // Ember lying shot
    placed(0, 25.85, 0.95, 2.8),         // Aurora second counter
    placed(1, 26.35, -1.15, 1.1),        // Ember back-house stone
    placed(1, 23.9, 1.85, 0.6),          // Ember wing stone
    placed(0, 27.15, 0.1, 1.9),          // Aurora back stone
  ];
  const running = placed(0, 17.9, -0.55, 0.7);
  running.thrown = true;
  running.vx = 3.1;
  running.vy = 0.32;
  running.spin = 0.8;
  stones.push(running);
  const trail = [];
  for (let i = 0; i <= 46; i++) {
    const t = i / 46;
    trail.push({
      x: SHEET.hackX + (running.x - SHEET.hackX) * t,
      y: -1.05 * Math.sin(t * Math.PI * 0.9) * (1 - t * 0.35) + running.y * t,
    });
  }
  return {
    stones, trail, sweeping: 0.92, phase: 'sliding',
    end: 4, totalEnds: 6, hammer: 1,
    scores: [3, 2],
    endScores: [
      { scorer: 0, points: 2 }, { scorer: 1, points: 1 },
      { scorer: 0, points: 1 }, null, null, null,
    ],
    turnTeam: 0, stonesLeft: [3, 4],
    message: 'AURORA — draw behind the guard!',
    hint: 'Ember lies shot. Sweep to hold the line and steal the end.',
    turnLabel: 'AURORA throwing · stone 6 of 8',
    modeLabel: 'You vs Ember skip · Pro',
    countingIds: countingIds(stones),
    banner: null, aim: null, preview: null,
  };
}

// Aiming at a take-out: broom on the Ember shot stone, dotted line
// bending with the turn, weight set to hit and roll.
export function aimScene() {
  const stones = [
    placed(1, 25.0, -0.35, 0.3),
    placed(0, 25.8, 0.8, 1.7),
    placed(1, 24.4, 1.3, 2.4),
    placed(0, 20.8, 1.05, 0.8),
    placed(1, 21.7, 1.6, 1.2),
  ];
  return {
    stones, trail: [], sweeping: 0, phase: 'aim',
    end: 2, totalEnds: 6, hammer: 0,
    scores: [1, 0],
    endScores: [{ scorer: 0, points: 1 }, null, null, null, null, null],
    turnTeam: 0, stonesLeft: [5, 5],
    message: 'AURORA — take out shot stone',
    hint: 'Aim with the mouse, set weight with the wheel, A/D for turn.',
    turnLabel: 'AURORA to throw · stone 4 of 8',
    modeLabel: 'You vs Ember skip · Pro',
    countingIds: countingIds(stones),
    banner: null,
    aim: { targetX: 25.0, targetY: -0.35, power: 6.35, spin: 0.8, call: 'TAKE-OUT' },
    preview: null, // filled by the main loop's simulator
  };
}

// The moment an end is counted, banner and all.
export function endScene() {
  const scene = coverScene();
  scene.stones = scene.stones.filter((s) => !s.thrown);
  scene.stones.push(placed(0, 25.18, 0.18, 1.0), placed(1, 26.0, -0.5, 2.2));
  scene.trail = [];
  scene.sweeping = 0;
  scene.phase = 'endSummary';
  scene.endScores[3] = { scorer: 0, points: 2 };
  scene.scores = [5, 2];
  scene.countingIds = countingIds(scene.stones);
  scene.message = 'End 4 counted — Aurora scores 2 without hammer!';
  scene.hint = 'A steal. Ember keeps the hammer for end 5.';
  scene.turnLabel = 'End 4 complete';
  scene.banner = { title: 'AURORA STEALS 2', sub: 'End 4 of 6 · Aurora 5 — 2 Ember · Ember keeps hammer' };
  return scene;
}

// Quiet attract position behind the title menu.
export function menuScene() {
  const scene = coverScene();
  scene.phase = 'menu';
  scene.message = 'Welcome to the Aurora Curling Club';
  scene.hint = 'Draw, guard, take out — eight stones each, hammer throws last.';
  scene.turnLabel = 'Choose your match';
  return scene;
}

function countingIds(stones) {
  const count = countEnd(stones);
  if (count.scorer === null) return new Set();
  const bestOther = count.counting.find((c) => c.team !== count.scorer);
  const limit = bestOther ? bestOther.dist : Infinity;
  return new Set(stones
    .filter((s) => s.team === count.scorer
      && Math.hypot(s.x - SHEET.teeX, s.y) < limit)
    .map((s) => s.id));
}
