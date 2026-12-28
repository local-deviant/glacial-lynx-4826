// Stone physics: sliding friction, curl from the turn, sweeping, and
// elastic stone-on-stone collisions. Pure functions over plain stone
// objects, so the AI, the aim preview and the tests all share one engine.

import { SHEET, PHYSICS, clamp } from './config.js';

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++, team, x, y,
    vx: 0, vy: 0, spin: 0, angle: 0,
    state: 'live',        // 'live' | 'out' (removed from play)
    thrown: false,        // the stone currently being delivered
    touched: false,       // has it made contact during this delivery?
    fade: 1,
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function anyStoneMoving(stones) {
  return stones.some((s) => s.state === 'live' && stoneSpeed(s) > PHYSICS.stopSpeed);
}

// Launch the delivery stone from the hack. `angle` is radians from the
// centre line, `power` the release speed, `spin` -1..1 (sign = turn hand).
export function deliverStone(stones, team, angle, power, spin) {
  const stone = makeStone(team, SHEET.hackX, 0);
  stone.vx = Math.cos(angle) * power;
  stone.vy = Math.sin(angle) * power;
  stone.spin = spin;
  stone.thrown = true;
  stones.push(stone);
  return stone;
}

// Advance every live stone by dt seconds. `sweeping` is 0..1 brush effort
// applied in front of the thrown stone. Returns collision events for sound.
export function stepWorld(stones, dt, sweeping = 0) {
  const events = [];
  for (const stone of stones) {
    if (stone.state !== 'live') continue;
    const speed = stoneSpeed(stone);
    if (speed <= 0) continue;
    const ux = stone.vx / speed;
    const uy = stone.vy / speed;
    const swept = stone.thrown ? sweeping : 0;

    // Curl: the turn bites harder as the stone slows, exactly when a
    // real stone starts to bend. Sweeping holds it straighter.
    const bite = clamp(1.18 - speed / 6.5, 0.22, 1);
    const lateral = stone.spin * PHYSICS.curl * bite * (1 - PHYSICS.sweepCurlCut * swept);
    stone.vx += -uy * lateral * dt;
    stone.vy += ux * lateral * dt;

    // Friction along the line of travel; a swept path is slicker.
    const decel = PHYSICS.friction * (1 - PHYSICS.sweepFrictionCut * swept);
    const newSpeed = Math.max(0, speed - decel * dt);
    const scale = speed > 0 ? newSpeed / speed : 0;
    stone.vx *= scale;
    stone.vy *= scale;
    if (newSpeed <= PHYSICS.stopSpeed) { stone.vx = 0; stone.vy = 0; }

    stone.x += stone.vx * dt;
    stone.y += stone.vy * dt;
    stone.angle += stone.spin * dt * 1.6;
    stone.spin *= Math.max(0, 1 - 0.05 * dt);
  }
  resolveCollisions(stones, events);
  removeOutOfPlay(stones);
  return events;
}

function resolveCollisions(stones, events) {
  const r = SHEET.stoneRadius;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (a.state !== 'live') continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (b.state !== 'live') continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = r * 2;
      if (dist >= minDist || dist === 0) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      // Separate the overlap evenly, then trade momentum along the normal.
      const push = (minDist - dist) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const relNormal = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (relNormal < 0) {
        const impulse = -(1 + PHYSICS.restitution) * relNormal / 2;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
        // A whisper of tangential drag and spin transfer, like real granite.
        const tx = -ny; const ty = nx;
        const relTangent = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty;
        a.vx += relTangent * 0.04 * tx; a.vy += relTangent * 0.04 * ty;
        b.vx -= relTangent * 0.04 * tx; b.vy -= relTangent * 0.04 * ty;
        b.spin += a.spin * 0.25;
        a.spin *= 0.6;
        a.touched = true;
        b.touched = true;
        events.push({ type: 'collision', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, strength: Math.min(1, -relNormal / 3) });
      }
    }
  }
}

function removeOutOfPlay(stones) {
  const r = SHEET.stoneRadius;
  for (const stone of stones) {
    if (stone.state !== 'live') continue;
    const pastBack = stone.x - r > SHEET.backLineX;
    const offSide = Math.abs(stone.y) - r > SHEET.halfWidth;
    if (pastBack || offSide) {
      stone.state = 'out';
      stone.vx = 0; stone.vy = 0;
    }
  }
}

// Release speed that lets a stone glide `distance` and stop, on clean ice.
export function drawWeight(distance) {
  return Math.sqrt(2 * PHYSICS.friction * Math.max(0, distance));
}

// Release speed that still carries `impactSpeed` after travelling `distance`.
export function hitWeight(distance, impactSpeed) {
  return Math.sqrt(2 * PHYSICS.friction * Math.max(0, distance) + impactSpeed * impactSpeed);
}

// How far sideways a full-turn draw bends over its whole run (for aiming).
export function expectedCurlDrift(spin, power) {
  return spin * clamp(power / 5.2, 0.4, 1.35) * 0.85;
}

// Simulate a delivery on a clone: used by the aim preview and the AI.
// Returns the resting stones, the thrown stone's path, and contact info.
export function simulateShot(stones, team, angle, power, spin, sweeping = 0) {
  const sim = cloneStones(stones);
  for (const s of sim) { s.thrown = false; s.touched = false; }
  const thrown = deliverStone(sim, team, angle, power, spin);
  const path = [{ x: thrown.x, y: thrown.y }];
  const dt = 1 / 60;
  let firstContact = null;
  for (let step = 0; step < 60 * 18; step++) {
    const events = stepWorld(sim, dt, sweeping);
    if (!firstContact && events.length) firstContact = { ...events[0] };
    if (step % 4 === 0) path.push({ x: thrown.x, y: thrown.y });
    if (!anyStoneMoving(sim)) break;
  }
  path.push({ x: thrown.x, y: thrown.y });
  return { stones: sim, thrown, path, firstContact };
}
