// Logic tests for FROSTLINE: physics, scoring, hammer, fouls and the AI.
// Run: node tests/logic.test.mjs   (exits non-zero on any failure)

import { SHEET } from '../game/src/config.js';
import { makeStone, simulateShot, drawWeight, hitWeight, stepWorld, deliverStone } from '../game/src/physics.js';
import { countEnd, nextHammer, throwOrder, judgeDelivery } from '../game/src/rules.js';
import { chooseAiShot, candidateShots } from '../game/src/ai.js';

let passed = 0;
let failed = 0;
function check(name, condition, detail = '') {
  if (condition) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name} ${detail}`); }
}
const at = (team, x, y) => makeStone(team, x, y);

// --- physics -------------------------------------------------------------
{
  const draw = simulateShot([], 0, 0, drawWeight(SHEET.teeX - SHEET.hackX), 0);
  check('draw weight stops near the button', Math.abs(draw.thrown.x - SHEET.teeX) < 1.1,
    `rested x=${draw.thrown.x.toFixed(2)}`);
}
{
  const straight = simulateShot([], 0, 0, 5.0, 0);
  const curled = simulateShot([], 0, 0, 5.0, 0.9);
  check('turn curls the stone sideways', curled.thrown.y > straight.thrown.y + 0.35,
    `straight y=${straight.thrown.y.toFixed(2)} curled y=${curled.thrown.y.toFixed(2)}`);
  const swept = simulateShot([], 0, 0, 5.0, 0.9, 1);
  check('sweeping runs farther and straighter',
    swept.thrown.x > curled.thrown.x + 0.5 && swept.thrown.y < curled.thrown.y,
    `swept x=${swept.thrown.x.toFixed(2)} y=${swept.thrown.y.toFixed(2)}`);
}
{
  const target = at(1, SHEET.teeX, 0);
  const hit = simulateShot([target], 0, 0,
    hitWeight(SHEET.teeX - SHEET.hackX, 2.6), 0);
  const moved = hit.stones.find((s) => s.team === 1);
  check('take-out removes the target from the button',
    moved.state !== 'live' || Math.hypot(moved.x - SHEET.teeX, moved.y) > 1.6,
    `target at ${moved.x.toFixed(2)},${moved.y.toFixed(2)} state=${moved.state}`);
  check('hitting stone stays in play near the house',
    hit.thrown.state === 'live' && hit.thrown.x > SHEET.teeX - 3);
}
{
  const stones = [];
  const stone = deliverStone(stones, 0, 0, 9.5, 0);
  for (let i = 0; i < 60 * 10 && stone.state === 'live'; i++) stepWorld(stones, 1 / 60, 0);
  check('overthrown stone leaves play past the back line', stone.state === 'out');
}

// --- scoring & hammer ------------------------------------------------------
{
  const stones = [at(0, 25.2, 0.2), at(0, 25.9, 0.4), at(1, 26.4, -0.5), at(1, 20.5, 0)];
  const count = countEnd(stones);
  check('closest team scores its closer stones', count.scorer === 0 && count.points === 2,
    JSON.stringify(count));
  check('scoring team gives up hammer', nextHammer(0, count) === 1);
  const blank = countEnd([at(0, 20.5, 0), at(1, 21.5, 1)]);
  check('no stones in house is a blank end', blank.scorer === null && blank.points === 0);
  check('blank end keeps hammer', nextHammer(1, blank) === 1);
  const order = throwOrder(1);
  check('non-hammer throws first, hammer last, 16 stones',
    order.length === 16 && order[0] === 0 && order[15] === 1);
}

// --- fouls -----------------------------------------------------------------
{
  const before = [];
  const weak = simulateShot(before, 0, 0, 2.7, 0);
  const verdict = judgeDelivery(before, weak.stones, weak.thrown, 0);
  check('stone stopping short of hog line is hogged', verdict.foul === 'hog',
    `rested x=${weak.thrown.x.toFixed(2)}`);
}
{
  const guard = at(1, 20.8, 0);
  const before = [guard];
  const peel = simulateShot(before, 0, 0, hitWeight(20.8 - SHEET.hackX, 3.2), 0);
  const verdict = judgeDelivery(before, peel.stones, peel.thrown, 2);
  check('removing an early free guard is a foul', verdict.foul === 'free-guard',
    `guard state=${peel.stones[0].state}`);
  const late = judgeDelivery(before, peel.stones, peel.thrown, 7);
  check('same peel is legal later in the end', late.foul === null);
}

// --- AI --------------------------------------------------------------------
{
  const stones = [at(0, 25.1, 0.1), at(1, 20.8, -0.2)];
  const menu = candidateShots(stones, 1, true);
  check('AI considers draws, guards and take-outs',
    menu.some((s) => s.label.includes('Draw'))
    && menu.some((s) => s.label.includes('guard'))
    && menu.some((s) => s.label.includes('Take-out')),
    `${menu.length} candidates`);
  let seed = 42;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const started = Date.now();
  const shot = chooseAiShot(stones, 1, 'champion', { stonesLeft: [7, 8] }, rand);
  const elapsed = Date.now() - started;
  check('AI picks a legal delivery quickly',
    shot.power >= 2.6 && shot.power <= 8.6 && elapsed < 4000,
    `${shot.label} power=${shot.power.toFixed(2)} in ${elapsed}ms`);
  // Play the AI shot out: it should improve or hold Ember's position.
  const result = simulateShot(stones, 1, shot.angle, shot.power, shot.spin);
  const count = countEnd(result.stones);
  check('AI shot leaves Ember counting or Aurora removed',
    count.scorer !== 0 || result.stones[0].state !== 'live',
    `scorer=${count.scorer}`);
}

// --- a full simulated end, AI vs AI ---------------------------------------
{
  let stones = [];
  let hammer = 0;
  const order = throwOrder(hammer);
  const left = [8, 8];
  let seed = 7;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < order.length; i++) {
    const team = order[i];
    const shot = chooseAiShot(stones, team, 'pro', { stonesLeft: [...left] }, rand);
    const result = simulateShot(stones, team, shot.angle, shot.power, shot.spin);
    stones = result.stones;
    left[team] -= 1;
  }
  const count = countEnd(stones);
  check('AI-vs-AI end completes with a countable house',
    stones.filter((s) => s.state === 'live').length >= 4,
    `scorer=${count.scorer} points=${count.points} live=${stones.filter((s) => s.state === 'live').length}`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
