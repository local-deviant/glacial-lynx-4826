// FROSTLINE match controller: turns, ends, hammer, aiming, sweeping,
// the AI skip's deliveries, overlays and the fixed-step game loop.
// Physics, rules, AI, rendering and sound live in their own modules.

import { SHEET, TEAMS, PHYSICS, clamp, otherTeam } from './config.js';
import {
  stepWorld, deliverStone, simulateShot, drawWeight, hitWeight,
  expectedCurlDrift, anyStoneMoving, stoneSpeed, cloneStones,
} from './physics.js';
import { countEnd, nextHammer, throwOrder, judgeDelivery, describeShot, isInHouse } from './rules.js';
import { chooseAiShot } from './ai.js';
import { CurlingAudio } from './audio.js';
import { drawScene, screenToWorld, VIEW } from './render.js';
import { coverScene, aimScene, endScene, menuScene } from './scenes.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = new CurlingAudio();
const params = new URLSearchParams(location.search);
const shotScene = params.get('shot');
const frozen = params.has('freeze');

const state = {
  phase: 'menu', stones: [], trail: [], sweeping: 0,
  end: 1, totalEnds: 6, hammer: 0, scores: [0, 0], endScores: [],
  turnTeam: 1, stonesLeft: [8, 8], order: [], throwIndex: 0,
  message: '', hint: '', turnLabel: '', modeLabel: '',
  countingIds: new Set(), banner: null, aim: null, preview: null,
  mode: 'ai', difficulty: 'pro', paused: false, aiTimer: 0,
  beforeShot: null, runningStone: null, sweepHeld: false, extraEnd: false,
};

function isHumanTurn() {
  return state.mode === '2p' || state.turnTeam === 0;
}

function teamLabel(team) {
  if (state.mode === '2p') return TEAMS[team].name;
  return team === 0 ? 'You (AURORA)' : 'EMBER skip';
}

function refreshCounting() {
  const count = countEnd(state.stones);
  if (count.scorer === null) { state.countingIds = new Set(); return; }
  const bestOther = count.counting.find((c) => c.team !== count.scorer);
  const limit = bestOther ? bestOther.dist : Infinity;
  state.countingIds = new Set(state.stones
    .filter((s) => s.team === count.scorer && Math.hypot(s.x - SHEET.teeX, s.y) < limit)
    .map((s) => s.id));
}

function startMatch() {
  state.mode = document.getElementById('opt-mode').value;
  state.difficulty = document.getElementById('opt-difficulty').value;
  state.totalEnds = Number(document.getElementById('opt-ends').value);
  state.scores = [0, 0];
  state.endScores = Array(state.totalEnds).fill(null);
  state.hammer = 0; // Aurora holds hammer in the first end.
  state.end = 1;
  state.extraEnd = false;
  state.modeLabel = state.mode === '2p'
    ? 'Two players, one sheet'
    : `You vs Ember skip · ${state.difficulty[0].toUpperCase()}${state.difficulty.slice(1)}`;
  hideOverlays();
  startEnd();
}

function startEnd() {
  state.stones = [];
  state.trail = [];
  state.order = throwOrder(state.hammer);
  state.throwIndex = 0;
  state.stonesLeft = [SHEET.stonesPerTeam, SHEET.stonesPerTeam];
  state.banner = null;
  refreshCounting();
  beginTurn();
}

function beginTurn() {
  state.turnTeam = state.order[state.throwIndex];
  const stoneNumber = SHEET.stonesPerTeam - state.stonesLeft[state.turnTeam] + 1;
  state.turnLabel = `${TEAMS[state.turnTeam].name} ${isHumanTurn() ? 'to throw' : 'throwing'} · stone ${stoneNumber} of 8`;
  state.trail = [];
  state.sweeping = 0;
  if (isHumanTurn()) {
    state.phase = 'aim';
    state.aim = { targetX: SHEET.teeX, targetY: 0, power: drawWeight(SHEET.teeX - SHEET.hackX), spin: 0.7, call: 'DRAW' };
    state.message = `${teamLabel(state.turnTeam)} — call the shot`;
    state.hint = state.throwIndex === 15
      ? 'Last stone of the end. Hammer decides it.'
      : 'Aim the broom, set the weight, choose the turn — then deliver.';
    updatePreview();
  } else {
    state.phase = 'aiThinking';
    state.aiTimer = 1.1;
    state.message = `${TEAMS[state.turnTeam].skip} studies the house…`;
    state.hint = 'The Ember skip is weighing a draw against the take-out.';
    state.preview = null;
  }
}

function aimAngle() {
  const drift = expectedCurlDrift(state.aim.spin, state.aim.power);
  return Math.atan2(state.aim.targetY - drift, state.aim.targetX - SHEET.hackX);
}

function updatePreview() {
  if (state.phase !== 'aim') return;
  state.preview = simulateShot(state.stones, state.turnTeam, aimAngle(), state.aim.power, state.aim.spin);
  // The preview line ends at first contact: past that, granite decides.
  if (state.preview.firstContact) {
    const hit = state.preview.firstContact;
    const cut = state.preview.path.findIndex(
      (p) => Math.hypot(p.x - hit.x, p.y - hit.y) < SHEET.stoneRadius * 1.6);
    if (cut > 2) state.preview.path = state.preview.path.slice(0, cut + 1);
  }
}

function callForPower(power) {
  if (power < 4.35) return 'GUARD';
  if (power < 5.6) return 'DRAW';
  if (power < 6.6) return 'HIT & ROLL';
  return 'TAKE-OUT';
}

function applyPreset(kind) {
  if (state.phase !== 'aim') return;
  if (kind === 'draw') {
    state.aim.targetX = SHEET.teeX; state.aim.targetY = 0;
    state.aim.power = drawWeight(SHEET.teeX - SHEET.hackX);
  } else if (kind === 'guard') {
    state.aim.targetX = 20.8; state.aim.targetY = 0;
    state.aim.power = drawWeight(20.8 - SHEET.hackX);
  } else if (kind === 'takeout') {
    const targets = state.stones.filter((s) => s.state === 'live' && s.team !== state.turnTeam && isInHouse(s));
    targets.sort((a, b) => Math.hypot(a.x - SHEET.teeX, a.y) - Math.hypot(b.x - SHEET.teeX, b.y));
    const target = targets[0] || { x: SHEET.teeX, y: 0 };
    state.aim.targetX = target.x; state.aim.targetY = target.y;
    state.aim.power = hitWeight(Math.hypot(target.x - SHEET.hackX, target.y), 2.4);
  }
  state.aim.power = clamp(state.aim.power, PHYSICS.minPower, PHYSICS.maxPower);
  state.aim.call = { draw: 'DRAW', guard: 'GUARD', takeout: 'TAKE-OUT' }[kind];
  updatePreview();
}

function deliver(angle, power, spin, label) {
  state.beforeShot = cloneStones(state.stones);
  state.runningStone = deliverStone(state.stones, state.turnTeam, angle, power, spin);
  state.stonesLeft[state.turnTeam] -= 1;
  state.phase = 'sliding';
  state.trail = [];
  state.message = `${TEAMS[state.turnTeam].name} — ${label}`;
  state.hint = isHumanTurn()
    ? 'Hold mouse or Space to sweep: farther, straighter.'
    : 'Watch the line — the sweepers are on it.';
  audio.ensureStarted();
  audio.release();
  audio.startSlide();
}

function deliverHumanShot() {
  if (state.phase !== 'aim' || state.paused) return;
  deliver(aimAngle(), state.aim.power, state.aim.spin, state.aim.call.toLowerCase());
}

function deliverAiShot() {
  const shot = chooseAiShot(state.stones, state.turnTeam, state.difficulty, {
    stonesLeft: [...state.stonesLeft],
  });
  deliver(shot.angle, shot.power, shot.spin, shot.label.toLowerCase());
}

function finishDelivery() {
  audio.stopSlide();
  const thrown = state.runningStone;
  const verdict = judgeDelivery(state.beforeShot, state.stones, thrown, state.throwIndex);
  if (verdict.foul === 'hog') {
    thrown.state = 'out';
    state.message = verdict.message;
  } else if (verdict.foul === 'free-guard') {
    state.stones = state.beforeShot; // restore the position, stone removed
    state.message = verdict.message;
  } else {
    state.message = `${TEAMS[state.turnTeam].name}: ${describeShot(state.beforeShot, state.stones, state.turnTeam)}`;
  }
  for (const stone of state.stones) stone.thrown = false;
  state.runningStone = null;
  state.sweeping = 0;
  refreshCounting();
  state.throwIndex += 1;
  if (state.throwIndex >= state.order.length) {
    setTimeout(countAndShowEnd, 900);
    state.phase = 'resting';
    state.hint = 'All stones thrown — counting the house…';
  } else {
    setTimeout(() => { if (state.phase === 'resting') beginTurn(); }, 850);
    state.phase = 'resting';
    state.hint = 'Stones at rest.';
  }
}

function countAndShowEnd() {
  const count = countEnd(state.stones);
  const endIndex = state.end - 1;
  if (endIndex < state.endScores.length) state.endScores[endIndex] = count;
  if (count.scorer !== null) state.scores[count.scorer] += count.points;
  const hammerBefore = state.hammer;
  state.hammer = nextHammer(state.hammer, count);
  audio.endChime(count.points);

  const matchDone = state.end >= state.totalEnds && state.scores[0] !== state.scores[1];
  const steal = count.scorer !== null && count.scorer !== hammerBefore;
  const title = count.scorer === null
    ? 'BLANK END'
    : `${TEAMS[count.scorer].name} ${steal ? 'STEALS' : 'SCORES'} ${count.points}`;
  state.banner = {
    title,
    sub: `End ${state.end} of ${state.totalEnds} · Aurora ${state.scores[0]} — ${state.scores[1]} Ember · Hammer: ${TEAMS[state.hammer].name}`,
  };
  state.message = count.scorer === null
    ? 'Blank end — hammer stays where it is.'
    : `${TEAMS[count.scorer].name} counts ${count.points}.`;
  state.hint = matchDone ? 'The match is decided.' : `Hammer passes to ${TEAMS[state.hammer].name}.`;
  state.turnLabel = `End ${state.end} complete`;
  state.phase = matchDone ? 'matchEnd' : 'endSummary';

  const summary = document.getElementById('summary');
  document.getElementById('summary-title').textContent = matchDone
    ? `${TEAMS[state.scores[0] > state.scores[1] ? 0 : 1].name} WINS ${Math.max(...state.scores)}–${Math.min(...state.scores)}`
    : title;
  document.getElementById('summary-body').textContent = matchDone
    ? 'Final score on the board. Take the ice again whenever you like.'
    : state.end >= state.totalEnds
      ? 'Scores are level — an extra end decides the match, hammer unchanged.'
      : `${state.banner.sub}. ${steal ? 'A steal against the hammer.' : ''}`;
  document.getElementById('btn-continue').textContent = matchDone ? 'Play again' : 'Next end';
  summary.classList.remove('hidden');
}

function continueAfterEnd() {
  document.getElementById('summary').classList.add('hidden');
  if (state.phase === 'matchEnd') {
    document.getElementById('menu').classList.remove('hidden');
    state.phase = 'menu';
    return;
  }
  if (state.end >= state.totalEnds) {
    state.totalEnds += 1;
    state.endScores.push(null);
    state.extraEnd = true;
  }
  state.end += 1;
  startEnd();
}

// ---- input ---------------------------------------------------------------

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (VIEW.width / rect.width),
    y: (event.clientY - rect.top) * (VIEW.height / rect.height),
  };
}

canvas.addEventListener('mousemove', (event) => {
  if (state.phase !== 'aim' || state.paused) return;
  const point = canvasPoint(event);
  const world = screenToWorld(point.x, point.y);
  state.aim.targetX = clamp(world.x, 12, 28.6);
  state.aim.targetY = clamp(world.y, -4.2, 4.2);
  updatePreview();
});

canvas.addEventListener('mousedown', (event) => {
  audio.ensureStarted();
  if (state.paused) return;
  if (state.phase === 'aim') deliverHumanShot();
  else if (state.phase === 'sliding' && isHumanTurn()) state.sweepHeld = true;
  event.preventDefault();
});
window.addEventListener('mouseup', () => { state.sweepHeld = false; });

canvas.addEventListener('wheel', (event) => {
  if (state.phase !== 'aim' || state.paused) return;
  event.preventDefault();
  state.aim.power = clamp(state.aim.power - Math.sign(event.deltaY) * 0.09, PHYSICS.minPower, PHYSICS.maxPower);
  state.aim.call = callForPower(state.aim.power);
  updatePreview();
}, { passive: false });

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === 'h') toggleOverlay('help');
  else if (key === 'p' || key === 'escape') togglePause();
  else if (key === 'm') audio.toggleMute();
  else if (key === ' ' && state.phase === 'sliding') { state.sweepHeld = true; event.preventDefault(); }
  else if (state.phase === 'aim' && !state.paused) {
    if (key === 'enter') deliverHumanShot();
    else if (key === '1') applyPreset('draw');
    else if (key === '2') applyPreset('guard');
    else if (key === '3') applyPreset('takeout');
    else if (key === 'a' || key === 'q') { state.aim.spin = clamp(state.aim.spin - 0.15, -1, 1); updatePreview(); }
    else if (key === 'd' || key === 'e') { state.aim.spin = clamp(state.aim.spin + 0.15, -1, 1); updatePreview(); }
    else if (key === 'arrowup') { state.aim.power = clamp(state.aim.power + 0.09, PHYSICS.minPower, PHYSICS.maxPower); state.aim.call = callForPower(state.aim.power); updatePreview(); event.preventDefault(); }
    else if (key === 'arrowdown') { state.aim.power = clamp(state.aim.power - 0.09, PHYSICS.minPower, PHYSICS.maxPower); state.aim.call = callForPower(state.aim.power); updatePreview(); event.preventDefault(); }
    else if (key === 'arrowleft') { state.aim.targetY = clamp(state.aim.targetY - 0.18, -4.2, 4.2); updatePreview(); event.preventDefault(); }
    else if (key === 'arrowright') { state.aim.targetY = clamp(state.aim.targetY + 0.18, -4.2, 4.2); updatePreview(); event.preventDefault(); }
  }
});
window.addEventListener('keyup', (event) => {
  if (event.key === ' ') state.sweepHeld = false;
});

// ---- overlays ------------------------------------------------------------

function hideOverlays() {
  for (const id of ['menu', 'help', 'pause', 'summary']) {
    document.getElementById(id).classList.add('hidden');
  }
}
function toggleOverlay(id) {
  document.getElementById(id).classList.toggle('hidden');
}
function togglePause() {
  if (state.phase === 'menu') return;
  state.paused = !state.paused;
  document.getElementById('pause').classList.toggle('hidden', !state.paused);
}

document.getElementById('btn-start').addEventListener('click', () => { audio.ensureStarted(); startMatch(); });
document.getElementById('btn-continue').addEventListener('click', continueAfterEnd);
document.getElementById('btn-help').addEventListener('click', () => toggleOverlay('help'));
document.getElementById('btn-close-help').addEventListener('click', () => toggleOverlay('help'));
document.getElementById('btn-pause').addEventListener('click', togglePause);
document.getElementById('btn-resume').addEventListener('click', togglePause);
document.getElementById('btn-mute').addEventListener('click', () => { audio.ensureStarted(); audio.toggleMute(); });
document.getElementById('btn-restart').addEventListener('click', () => {
  hideOverlays();
  document.getElementById('menu').classList.remove('hidden');
  state.phase = 'menu';
});

// ---- loop ----------------------------------------------------------------

let lastTime = performance.now();
let accumulator = 0;

function frame(now) {
  const elapsed = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (!state.paused && !frozen) {
    accumulator += elapsed;
    const step = 1 / 120;
    while (accumulator >= step) {
      tick(step);
      accumulator -= step;
    }
  }
  drawScene(ctx, state, frozen ? 2.0 : now / 1000);
  requestAnimationFrame(frame);
}

function tick(dt) {
  if (state.phase === 'aiThinking') {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0) deliverAiShot();
    return;
  }
  if (state.phase !== 'sliding') return;

  const running = state.runningStone;
  if (isHumanTurn()) {
    state.sweeping += ((state.sweepHeld ? 1 : 0) - state.sweeping) * Math.min(1, dt * 7);
  } else if (running) {
    // The AI sweepers work while the stone is short of the house.
    const wantsSweep = running.x < SHEET.teeX - 1 && stoneSpeed(running) > 0.6;
    state.sweeping += ((wantsSweep ? 0.85 : 0) - state.sweeping) * Math.min(1, dt * 5);
  }
  const events = stepWorld(state.stones, dt, state.sweeping);
  for (const event of events) audio.collision(event.strength);
  if (running && running.state === 'live') {
    audio.setSlideLevel(stoneSpeed(running) / PHYSICS.maxPower, state.sweeping > 0.1);
    if (state.sweeping > 0.12) {
      state.trail.push({ x: running.x, y: running.y });
      if (state.trail.length > 220) state.trail.shift();
    }
  }
  if (!anyStoneMoving(state.stones)) finishDelivery();
}

// ---- boot: menu attract scene, or a staged screenshot scene -------------

function boot() {
  if (shotScene === 'cover') Object.assign(state, coverScene());
  else if (shotScene === 'aim') { Object.assign(state, aimScene()); updatePreview(); }
  else if (shotScene === 'end') Object.assign(state, endScene());
  else Object.assign(state, menuScene());
  if (shotScene && shotScene !== 'menu') hideOverlays();
  else document.getElementById('menu').classList.remove('hidden');
  window.FROSTLINE = { state, startMatch, deliverHumanShot, applyPreset };
  requestAnimationFrame(frame);
}

boot();
