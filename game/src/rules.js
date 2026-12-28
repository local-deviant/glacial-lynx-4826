// Curling rules: counting the house, hammer, hog line, the free guard
// zone and who throws when. Kept separate from physics so the scoring
// can be unit-tested without a browser.

import { SHEET, otherTeam } from './config.js';

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.teeX, stone.y);
}

// A stone counts if any part of it touches the house.
export function isInHouse(stone) {
  return stone.state === 'live'
    && distanceToButton(stone) <= SHEET.houseRadius + SHEET.stoneRadius;
}

// Count an end: only the team with the closest stone scores, one point
// for each of its stones closer than the opponent's best.
export function countEnd(stones) {
  const counting = stones.filter(isInHouse)
    .map((s) => ({ team: s.team, dist: distanceToButton(s) }))
    .sort((a, b) => a.dist - b.dist);
  if (!counting.length) return { scorer: null, points: 0, counting };
  const scorer = counting[0].team;
  const bestOther = counting.find((c) => c.team !== scorer);
  const limit = bestOther ? bestOther.dist : Infinity;
  const points = counting.filter((c) => c.team === scorer && c.dist < limit).length;
  return { scorer, points, counting };
}

// The team that scores gives up the hammer; a blank end keeps it.
export function nextHammer(hammer, count) {
  if (count.scorer === null) return hammer;
  return otherTeam(count.scorer);
}

// Throwing order for one end: the team without hammer leads off, then
// the teams alternate until both have thrown every stone.
export function throwOrder(hammer) {
  const order = [];
  const first = otherTeam(hammer);
  for (let i = 0; i < SHEET.stonesPerTeam; i++) order.push(first, hammer);
  return order;
}

// The free guard zone: between the hog line and the tee line, outside
// the house. Early in an end an opponent's guard there may not be
// removed from play (the five-rock rule, simplified to removal only).
export function isInFreeGuardZone(stone) {
  return stone.state === 'live'
    && stone.x > SHEET.hogLineX
    && stone.x < SHEET.teeX
    && !isInHouse(stone);
}

export const FREE_GUARD_STONES = 5;

// After a delivery comes to rest, judge the rules that can remove the
// thrown stone or restore the position. `before` is the snapshot taken
// before the throw; `thrownIndex` is how many stones had been thrown
// in the end before this one. Returns a verdict describing any foul.
export function judgeDelivery(before, after, thrownStone, thrownIndex) {
  // Hog line: a stone that never touches anything must cross fully.
  if (thrownStone.state === 'live' && !thrownStone.touched
      && thrownStone.x - SHEET.stoneRadius < SHEET.hogLineX) {
    return { foul: 'hog', message: 'Hogged stone — it never crossed the hog line, so it comes off.' };
  }
  // Free guard zone: an early take-out that removes an opponent guard
  // from play is a foul; the position is restored and the stone removed.
  if (thrownIndex < FREE_GUARD_STONES) {
    const removedGuard = before.some((old) => {
      if (old.team === thrownStone.team || !isInFreeGuardZone(old)) return false;
      const now = after.find((s) => s.id === old.id);
      return !now || now.state !== 'live';
    });
    if (removedGuard) {
      return { foul: 'free-guard', message: 'Free guard zone — that guard cannot be removed yet. Position restored.' };
    }
  }
  return { foul: null, message: null };
}

// Human-readable call for what a finished shot achieved.
export function describeShot(before, after, team) {
  const beforeCount = countEnd(before);
  const afterCount = countEnd(after);
  const removed = before.filter((old) => {
    const now = after.find((s) => s.id === old.id);
    return old.state === 'live' && now && now.state !== 'live';
  });
  const tookOut = removed.some((s) => s.team !== team);
  const shotStone = after[after.length - 1];
  if (afterCount.scorer === team && beforeCount.scorer !== team) {
    return tookOut ? 'Take-out — and now lying shot!' : 'Drawn in for shot stone.';
  }
  if (tookOut) return 'Clean take-out.';
  if (shotStone && isInFreeGuardZone(shotStone)) return 'Guard up, centre protected.';
  if (shotStone && isInHouse(shotStone)) return 'In the house, counting.';
  return 'Stone comes to rest.';
}
