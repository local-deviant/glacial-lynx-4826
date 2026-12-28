// The opposing skip. Rather than scripted lines, the AI builds a menu of
// candidate shots — draws, guards, take-outs, hit-and-rolls — simulates
// every one on the real physics engine, and plays the best resting
// position it can find. Difficulty is honest execution noise.

import { SHEET, PHYSICS, DIFFICULTIES, clamp, otherTeam } from './config.js';
import { simulateShot, drawWeight, hitWeight, expectedCurlDrift } from './physics.js';
import { countEnd, isInHouse, isInFreeGuardZone, distanceToButton } from './rules.js';

// Value of a resting position for `team`: points on the board dominate,
// then shot-stone quality, guards in front, and stones left in danger.
export function evaluatePosition(stones, team, stonesLeftForTeam, stonesLeftForOther) {
  const count = countEnd(stones);
  let value = 0;
  if (count.scorer === team) value += count.points * 14;
  if (count.scorer === otherTeam(team)) value -= count.points * 14;
  for (const stone of stones) {
    if (stone.state !== 'live') continue;
    const sign = stone.team === team ? 1 : -1;
    const dist = distanceToButton(stone);
    if (isInHouse(stone)) value += sign * Math.max(0, 3.4 - dist) * 2.2;
    if (isInFreeGuardZone(stone)) {
      // A centre guard is a wall; a corner guard is a doorway.
      const centrality = Math.max(0, 1.6 - Math.abs(stone.y));
      const depth = clamp((stone.x - SHEET.hogLineX) / 12, 0, 1);
      value += sign * centrality * (1.2 + depth * 1.6);
    }
  }
  // Hammer is worth more with stones still to come.
  value += (stonesLeftForTeam - stonesLeftForOther) * 0.35;
  return value;
}

function aimAngle(targetX, targetY, spin, power) {
  const drift = expectedCurlDrift(spin, power);
  return Math.atan2(targetY - drift, targetX - SHEET.hackX);
}

// Every shot the skip is willing to consider, as delivery parameters.
export function candidateShots(stones, team, full) {
  const shots = [];
  const spins = full ? [-0.85, -0.45, 0.45, 0.85] : [-0.7, 0.7];
  const addDraw = (tx, ty, label, extra = 0) => {
    for (const spin of spins) {
      const dist = Math.hypot(tx - SHEET.hackX, ty);
      const power = clamp(drawWeight(dist) + extra, PHYSICS.minPower, PHYSICS.maxPower);
      shots.push({ angle: aimAngle(tx, ty, spin, power), power, spin, label });
    }
  };

  // Draws: to the button, behind cover, and to the wings of the house.
  addDraw(SHEET.teeX, 0, 'Draw to the button');
  addDraw(SHEET.teeX + 0.7, 0.55, 'Draw behind cover');
  addDraw(SHEET.teeX + 0.7, -0.55, 'Draw behind cover');
  if (full) {
    addDraw(SHEET.teeX - 0.9, 1.15, 'Draw to the wing');
    addDraw(SHEET.teeX - 0.9, -1.15, 'Draw to the wing');
    addDraw(SHEET.teeX + 1.35, 0, 'Draw to the back of the house');
  }

  // Guards: centre and corner, at two depths.
  addDraw(20.6, 0, 'Centre guard');
  addDraw(21.8, 0.35, 'Centre guard');
  if (full) {
    addDraw(20.9, 1.7, 'Corner guard');
    addDraw(20.9, -1.7, 'Corner guard');
  }

  // Take-outs and hit-and-rolls on every opposing stone that matters.
  const targets = stones.filter((s) => s.state === 'live' && s.team !== team
    && (isInHouse(s) || isInFreeGuardZone(s)));
  for (const target of targets) {
    const dist = Math.hypot(target.x - SHEET.hackX, target.y);
    for (const spin of spins) {
      for (const impact of full ? [1.7, 2.6] : [2.2]) {
        const power = clamp(hitWeight(dist, impact), PHYSICS.minPower, PHYSICS.maxPower);
        shots.push({
          angle: aimAngle(target.x, target.y, spin, power), power, spin,
          label: isInHouse(target) ? 'Take-out' : 'Peel the guard',
        });
      }
      // Hit and roll sideways into cover.
      const rollPower = clamp(hitWeight(dist, 1.15), PHYSICS.minPower, PHYSICS.maxPower);
      shots.push({
        angle: aimAngle(target.x, target.y + 0.28, spin, rollPower),
        power: rollPower, spin, label: 'Hit and roll',
      });
    }
    // Freeze onto an opposing shot stone.
    if (full && isInHouse(target)) {
      addDraw(target.x - SHEET.stoneRadius * 2 - 0.04, target.y, 'Freeze');
    }
  }
  return shots;
}

// Pick and play one shot. `context` carries stones remaining per team so
// the evaluation can price last-stone advantage.
export function chooseAiShot(stones, team, difficultyKey, context, random = Math.random) {
  const difficulty = DIFFICULTIES[difficultyKey] || DIFFICULTIES.pro;
  const candidates = candidateShots(stones, team, difficulty.candidates === 'full');
  let best = null;
  for (const shot of candidates) {
    const result = simulateShot(stones, team, shot.angle, shot.power, shot.spin);
    const value = evaluatePosition(
      result.stones, team,
      Math.max(0, context.stonesLeft[team] - 1),
      context.stonesLeft[otherTeam(team)],
    );
    if (!best || value > best.value) best = { ...shot, value };
  }
  // Execution noise: the skip calls the right shot, the arm is human.
  const gauss = () => (random() + random() + random() - 1.5) / 1.5;
  return {
    angle: best.angle + gauss() * difficulty.aimNoise,
    power: clamp(best.power * (1 + gauss() * difficulty.powerNoise), PHYSICS.minPower, PHYSICS.maxPower),
    spin: best.spin,
    label: best.label,
    value: best.value,
  };
}
