// Canvas rendering: the sheet from above, granite stones, sweepers with
// a glossy brush trail, and a scoreboard in the sport's own spirit.
// Everything is drawn with code — no image assets, no network.

import { SHEET, RINGS, TEAMS, PHYSICS, seededRandom, clamp } from './config.js';
import { stoneSpeed } from './physics.js';
import { isInHouse, distanceToButton } from './rules.js';

export const VIEW = { width: 1280, height: 720, sheetX: 56, sheetY: 196, scale: 38.93, centreY: 371 };

export function worldToScreen(x, y) {
  return { x: VIEW.sheetX + x * VIEW.scale, y: VIEW.centreY + y * VIEW.scale };
}
export function screenToWorld(px, py) {
  return { x: (px - VIEW.sheetX) / VIEW.scale, y: (py - VIEW.centreY) / VIEW.scale };
}

const ICE_SPECKLE = (() => {
  const rand = seededRandom(20261228);
  return Array.from({ length: 900 }, () => ({
    x: rand() * SHEET.length, y: (rand() * 2 - 1) * SHEET.halfWidth,
    r: 0.6 + rand() * 1.7, a: 0.04 + rand() * 0.1,
  }));
})();

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawScene(ctx, state, time) {
  drawArena(ctx);
  drawIceSheet(ctx);
  drawHouseRings(ctx);
  drawSheetLines(ctx);
  drawBrushTrail(ctx, state);
  if (state.phase === 'aim') drawAimPreview(ctx, state, time);
  for (const stone of state.stones) if (stone.state === 'live') drawStone(ctx, stone, state, time);
  drawSweepers(ctx, state, time);
  drawScoreboard(ctx, state);
  drawControlBar(ctx, state, time);
  if (state.banner) drawBanner(ctx, state.banner);
}

function drawArena(ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, '#0b1e33');
  grad.addColorStop(0.55, '#102a44');
  grad.addColorStop(1, '#081728');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Aurora ribbons over the club roof — the house colours of the Aurora rink.
  for (let band = 0; band < 3; band++) {
    ctx.beginPath();
    for (let x = 0; x <= VIEW.width; x += 32) {
      const y = 26 + band * 15 + Math.sin(x / 210 + band * 1.7) * 13;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = ['rgba(25,184,166,0.20)', 'rgba(64,156,255,0.16)', 'rgba(150,90,255,0.12)'][band];
    ctx.lineWidth = 9 - band * 2;
    ctx.stroke();
  }
  // Advertising boards along both sides of the sheet.
  const boards = ['FROSTLINE', 'AURORA CURLING CLUB', 'GRANITE & GLIDE', 'SWEEP HARD', 'EST. 2026'];
  ctx.font = '700 17px Arial, sans-serif';
  ctx.textAlign = 'center';
  boards.forEach((text, i) => {
    const x = 70 + i * 238;
    for (const y of [158, 552]) {
      ctx.fillStyle = i % 2 ? '#12395e' : '#0e4d47';
      roundedRect(ctx, x, y, 226, 30, 6);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.fillText(text, x + 113, y + 21);
    }
  });
}

function sheetRect() {
  const top = worldToScreen(0, -SHEET.halfWidth);
  return { x: top.x, y: top.y, w: SHEET.length * VIEW.scale, h: SHEET.halfWidth * 2 * VIEW.scale };
}

function drawIceSheet(ctx) {
  const r = sheetRect();
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 8;
  const grad = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
  grad.addColorStop(0, '#dceef7');
  grad.addColorStop(0.5, '#f4fafd');
  grad.addColorStop(1, '#d3e7f2');
  ctx.fillStyle = grad;
  roundedRect(ctx, r.x, r.y, r.w, r.h, 14);
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundedRect(ctx, r.x, r.y, r.w, r.h, 14);
  ctx.clip();
  // Pebbled ice texture.
  for (const dot of ICE_SPECKLE) {
    const p = worldToScreen(dot.x, dot.y);
    ctx.fillStyle = `rgba(120,170,205,${dot.a})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Faint skate-polish sheen bands.
  for (let i = 0; i < 5; i++) {
    const y = r.y + (r.h / 5) * i + 18;
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.fillRect(r.x, y, r.w, 9);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(90,140,180,0.65)';
  ctx.lineWidth = 2;
  roundedRect(ctx, r.x, r.y, r.w, r.h, 14);
  ctx.stroke();
}

function drawHouseRings(ctx) {
  const centre = worldToScreen(SHEET.teeX, 0);
  for (const ring of RINGS) {
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, ring.radius * VIEW.scale, 0, Math.PI * 2);
    ctx.fillStyle = ring.fill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(30,60,90,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  // Button cross.
  ctx.strokeStyle = '#c73e4e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(centre.x - 9, centre.y); ctx.lineTo(centre.x + 9, centre.y);
  ctx.moveTo(centre.x, centre.y - 9); ctx.lineTo(centre.x, centre.y + 9);
  ctx.stroke();
}

function drawSheetLines(ctx) {
  const top = worldToScreen(0, -SHEET.halfWidth).y;
  const bottom = worldToScreen(0, SHEET.halfWidth).y;
  const line = (worldX, colour, width, dash = []) => {
    const x = worldToScreen(worldX, 0).x;
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(x, top + 4);
    ctx.lineTo(x, bottom - 4);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  // Free guard zone tint between hog line and tee line.
  const fgzLeft = worldToScreen(SHEET.hogLineX, 0).x;
  const fgzRight = worldToScreen(SHEET.teeX - SHEET.houseRadius, 0).x;
  ctx.fillStyle = 'rgba(255,209,102,0.10)';
  ctx.fillRect(fgzLeft, top + 4, fgzRight - fgzLeft, bottom - top - 8);
  ctx.font = '700 12px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(150,105,20,0.75)';
  ctx.fillText('FREE GUARD ZONE', (fgzLeft + fgzRight) / 2, bottom - 12);
  line(SHEET.hogLineX, '#c73e4e', 5);            // hog line
  line(SHEET.teeX, 'rgba(40,80,120,0.55)', 2);   // tee line
  line(SHEET.backLineX, 'rgba(40,80,120,0.7)', 3);
  // Centre line, dashed.
  ctx.strokeStyle = 'rgba(40,80,120,0.4)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 9]);
  ctx.beginPath();
  ctx.moveTo(worldToScreen(0.4, 0).x, VIEW.centreY);
  ctx.lineTo(worldToScreen(SHEET.length - 0.4, 0).x, VIEW.centreY);
  ctx.stroke();
  ctx.setLineDash([]);
  // The hack: two footholds the delivery pushes from.
  const hack = worldToScreen(SHEET.hackX, 0);
  ctx.fillStyle = '#33506e';
  for (const dy of [-16, 16]) {
    roundedRect(ctx, hack.x - 26, hack.y + dy - 6, 34, 12, 5);
    ctx.fill();
  }
  // Labels a new player can learn from.
  ctx.font = '700 13px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(160,40,60,0.9)';
  ctx.fillText('HOG LINE', worldToScreen(SHEET.hogLineX, 0).x, top + 20);
  ctx.fillStyle = 'rgba(40,80,120,0.85)';
  ctx.fillText('HOUSE', worldToScreen(SHEET.teeX, 0).x, top + 20);
  ctx.fillText('HACK', hack.x, bottom - 12);
}

// The glossy swept path: two bright streaks where the brushes polished
// the ice, fading behind the running stone.
function drawBrushTrail(ctx, state) {
  if (!state.trail || state.trail.length < 2) return;
  for (const offset of [-9, 9]) {
    ctx.beginPath();
    state.trail.forEach((point, i) => {
      const p = worldToScreen(point.x, point.y);
      if (i === 0) ctx.moveTo(p.x, p.y + offset);
      else ctx.lineTo(p.x, p.y + offset);
    });
    ctx.strokeStyle = 'rgba(90,175,230,0.45)';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 4.5;
    ctx.stroke();
  }
}

export function drawStone(ctx, stone, state, time) {
  const p = worldToScreen(stone.x, stone.y);
  const r = SHEET.stoneRadius * VIEW.scale;
  const team = TEAMS[stone.team];
  // Counting stones wear a soft halo so the score reads at a glance.
  if (state && state.countingIds && state.countingIds.has(stone.id)) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 7 + Math.sin(time * 3) * 1.5, 0, Math.PI * 2);
    ctx.strokeStyle = team.glow;
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(p.x + 3, p.y + 5, r * 0.98, r * 0.9, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(25,50,80,0.30)';
  ctx.fill();
  const granite = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.15, p.x, p.y, r);
  granite.addColorStop(0, '#9aa7b4');
  granite.addColorStop(0.65, '#6d7a89');
  granite.addColorStop(1, '#49545f');
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fillStyle = granite;
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,35,55,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Running band and team-coloured top.
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.78, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.62, 0, Math.PI * 2);
  ctx.fillStyle = team.handle;
  ctx.fill();
  ctx.strokeStyle = team.handleDark;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Handle: a grip bar that turns with the stone's rotation.
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(stone.angle);
  ctx.fillStyle = team.handleDark;
  roundedRect(ctx, -r * 0.52, -r * 0.17, r * 1.04, r * 0.34, r * 0.16);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  roundedRect(ctx, -r * 0.52, -r * 0.17, r * 1.04, r * 0.13, r * 0.06);
  ctx.fill();
  ctx.restore();
}

// Two sweepers flank the running stone, brushes scrubbing the ice in
// front of it; the skip stands by the house calling the line.
function drawSweepers(ctx, state, time) {
  const running = state.stones.find((s) => s.thrown && s.state === 'live' && stoneSpeed(s) > 0.05);
  const skipTeam = state.turnTeam;
  drawFigure(ctx, worldToScreen(28.85, -3.05), TEAMS[skipTeam], time, 'skip');
  if (!running) return;
  const speed = stoneSpeed(running);
  const ux = running.vx / speed;
  const uy = running.vy / speed;
  for (const side of [-1, 1]) {
    const wx = running.x + ux * (0.55 + side * 0.3) - uy * side * 0.95;
    const wy = running.y + uy * 0.55 + ux * side * 0.95;
    const p = worldToScreen(wx, wy);
    drawFigure(ctx, p, TEAMS[running.team], time + side, state.sweeping > 0.05 ? 'sweep' : 'glide');
    // Brush head scrubbing ahead of the stone.
    const scrub = state.sweeping > 0.05 ? Math.sin(time * 26 + side * 2) * 0.16 : 0;
    const brush = worldToScreen(running.x + ux * (0.62 + scrub) - uy * side * 0.34,
      running.y + uy * (0.62 + scrub) + ux * side * 0.34);
    ctx.strokeStyle = '#7a4a21';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + 6);
    ctx.lineTo(brush.x, brush.y);
    ctx.stroke();
    ctx.save();
    ctx.translate(brush.x, brush.y);
    ctx.rotate(Math.atan2(uy, ux));
    ctx.fillStyle = TEAMS[running.team].handle;
    roundedRect(ctx, -4, -15, 9, 30, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = -12; i <= 12; i += 6) ctx.fillRect(-2, i, 5, 3);
    ctx.restore();
    if (state.sweeping > 0.05) drawIceSpray(ctx, brush, time, side);
  }
}

function drawFigure(ctx, p, team, time, pose) {
  const bob = pose === 'sweep' ? Math.sin(time * 13) * 2.2 : Math.sin(time * 2.4) * 1.2;
  ctx.beginPath();
  ctx.ellipse(p.x + 2, p.y + 17, 13, 5, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(25,50,80,0.28)';
  ctx.fill();
  // Legs in a sliding stride, team jacket, head with a bobble hat.
  ctx.strokeStyle = '#22344a';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y + 4 + bob);
  ctx.lineTo(p.x - 9, p.y + 16);
  ctx.moveTo(p.x, p.y + 4 + bob);
  ctx.lineTo(p.x + 11, p.y + 15);
  ctx.stroke();
  ctx.fillStyle = team.handle;
  roundedRect(ctx, p.x - 13, p.y - 15 + bob, 26, 22, 9);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(p.x - 13, p.y - 2 + bob, 26, 4);
  ctx.beginPath();
  ctx.arc(p.x, p.y - 22 + bob, 7.5, 0, Math.PI * 2);
  ctx.fillStyle = '#f2c49b';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(p.x, p.y - 25 + bob, 8, Math.PI, Math.PI * 2);
  ctx.fillStyle = team.handleDark;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(p.x, p.y - 33 + bob, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
}

function drawIceSpray(ctx, brush, time, side) {
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 7; i++) {
    const phase = (time * 3 + i * 0.37 + side) % 1;
    ctx.beginPath();
    ctx.arc(brush.x - phase * 26, brush.y + (i - 3) * 4 * phase, 1.8 - phase, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawAimPreview(ctx, state, time) {
  const preview = state.preview;
  if (!preview) return;
  // Dotted predicted line, bending with the chosen turn.
  preview.path.forEach((point, i) => {
    if (i % 2) return;
    const p = worldToScreen(point.x, point.y);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20,90,140,0.75)';
    ctx.fill();
  });
  // Ghost of the stone where the weight says it will rest.
  const rest = preview.path[preview.path.length - 1];
  const rp = worldToScreen(rest.x, rest.y);
  ctx.beginPath();
  ctx.arc(rp.x, rp.y, SHEET.stoneRadius * VIEW.scale, 0, Math.PI * 2);
  ctx.strokeStyle = TEAMS[state.turnTeam].handle;
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 5]);
  ctx.stroke();
  ctx.setLineDash([]);
  // The skip's broom: the target the delivery is aimed at.
  const target = worldToScreen(state.aim.targetX, state.aim.targetY);
  ctx.strokeStyle = '#7a4a21';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(target.x, target.y - 34);
  ctx.lineTo(target.x, target.y + 4);
  ctx.stroke();
  ctx.fillStyle = TEAMS[state.turnTeam].handle;
  roundedRect(ctx, target.x - 13, target.y + 2, 26, 9, 4);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(target.x, target.y, 12 + Math.sin(time * 4) * 2, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(199,62,78,0.8)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // A stone waiting in the hack.
  drawStone(ctx, { x: SHEET.hackX, y: 0, team: state.turnTeam, angle: state.aim.spin * 0.6, id: -1 }, null, time);
}

function drawHammerIcon(ctx, x, y, colour) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.6);
  ctx.fillStyle = '#8a5a2b';
  roundedRect(ctx, -3, -2, 6, 24, 3);
  ctx.fill();
  ctx.fillStyle = colour;
  roundedRect(ctx, -13, -13, 26, 12, 4);
  ctx.fill();
  ctx.restore();
}

function drawScoreboard(ctx, state) {
  ctx.fillStyle = 'rgba(6,24,42,0.88)';
  roundedRect(ctx, 40, 34, 1200, 112, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,200,230,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 34px Georgia, serif';
  ctx.fillText('FROSTLINE', 64, 78);
  ctx.font = '600 15px Arial, sans-serif';
  ctx.fillStyle = '#9fd8e8';
  ctx.fillText('Aurora Curling Club', 66, 104);
  ctx.font = '600 14px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText(state.modeLabel, 66, 128);

  // End columns.
  const tableX = 478;
  const colW = 40;
  ctx.textAlign = 'center';
  ctx.font = '700 13px Arial, sans-serif';
  ctx.fillStyle = '#9fd8e8';
  for (let end = 1; end <= state.totalEnds; end++) {
    ctx.fillText(String(end), tableX + (end - 0.5) * colW, 58);
  }
  ctx.fillText('TOTAL', tableX + state.totalEnds * colW + 42, 58);

  TEAMS.forEach((team, t) => {
    const y = 88 + t * 40;
    ctx.fillStyle = team.handle;
    roundedRect(ctx, 300, y - 19, 16, 16, 5);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.font = '800 19px Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(team.name, 322, y - 4);
    // Hammer sits beside the team that throws last this end.
    if (state.hammer === t) drawHammerIcon(ctx, 322 + ctx.measureText(team.name).width + 24, y - 12, '#ffd166');
    ctx.textAlign = 'center';
    for (let end = 1; end <= state.totalEnds; end++) {
      const x = tableX + (end - 1) * colW;
      const isCurrent = end === state.end && state.phase !== 'matchEnd';
      ctx.fillStyle = isCurrent ? 'rgba(255,209,102,0.22)' : 'rgba(255,255,255,0.07)';
      roundedRect(ctx, x + 3, y - 24, colW - 6, 32, 6);
      ctx.fill();
      const scored = state.endScores[end - 1];
      ctx.font = '800 19px Arial, sans-serif';
      ctx.fillStyle = scored && scored.scorer === t ? '#ffd166' : 'rgba(255,255,255,0.55)';
      ctx.fillText(scored ? (scored.scorer === t ? String(scored.points) : '0') : '·', x + colW / 2, y - 2);
    }
    ctx.font = '800 30px Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(state.scores[t]), tableX + state.totalEnds * colW + 42, y - 1);
  });

  // End / hammer / turn pill on the right.
  const pillX = tableX + state.totalEnds * colW + 96;
  ctx.fillStyle = 'rgba(255,209,102,0.16)';
  roundedRect(ctx, pillX, 48, 1200 - (pillX - 40) - 24, 82, 12);
  ctx.fill();
  ctx.textAlign = 'center';
  const cx = pillX + (1200 - (pillX - 40) - 24) / 2;
  ctx.font = '800 21px Arial, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText(state.phase === 'matchEnd' ? 'MATCH OVER' : `END ${state.end} OF ${state.totalEnds}`, cx, 78);
  ctx.font = '700 15px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`Hammer: ${TEAMS[state.hammer].name}`, cx, 100);
  ctx.font = '600 14px Arial, sans-serif';
  ctx.fillStyle = '#9fd8e8';
  ctx.fillText(state.turnLabel, cx, 121);
}

function drawControlBar(ctx, state, time) {
  ctx.fillStyle = 'rgba(6,24,42,0.88)';
  roundedRect(ctx, 40, 594, 1200, 104, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,200,230,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // The skip's call / last shot result.
  ctx.textAlign = 'left';
  ctx.font = '800 20px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(state.message, 64, 632);
  ctx.font = '600 15px Arial, sans-serif';
  ctx.fillStyle = '#9fd8e8';
  ctx.fillText(state.hint, 64, 660);
  // Stones remaining as pips for both teams.
  TEAMS.forEach((team, t) => {
    const y = 676 + t * 0;
    ctx.fillStyle = team.handle;
    ctx.font = '700 12px Arial, sans-serif';
    ctx.fillText(team.short, 64 + t * 150, y + 4);
    for (let i = 0; i < SHEET.stonesPerTeam; i++) {
      ctx.beginPath();
      ctx.arc(104 + t * 150 + i * 13, y, 5, 0, Math.PI * 2);
      ctx.fillStyle = i < state.stonesLeft[t] ? team.handle : 'rgba(255,255,255,0.18)';
      ctx.fill();
    }
  });

  if (state.phase === 'aim') drawWeightMeter(ctx, state);
  if (state.phase === 'sliding') drawSweepMeter(ctx, state, time);

  ctx.textAlign = 'right';
  ctx.font = '600 13.5px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  const lines = [
    'Mouse: aim · Wheel / ↑↓: weight · A/D: turn',
    'Click / Enter: deliver · Hold mouse / Space: sweep',
    '1/2/3 shot presets · P pause · H help · M mute',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 1216, 628 + i * 22));
}

function drawWeightMeter(ctx, state) {
  const x = 585; const y = 632; const w = 275;
  ctx.textAlign = 'left';
  ctx.font = '800 14px Arial, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText(`WEIGHT — ${state.aim.call}`, x, y - 8);
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#19b8a6');
  grad.addColorStop(0.55, '#ffd166');
  grad.addColorStop(1, '#c73e4e');
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  roundedRect(ctx, x, y, w, 18, 9);
  ctx.fill();
  const share = clamp((state.aim.power - PHYSICS.minPower) / (PHYSICS.maxPower - PHYSICS.minPower), 0, 1);
  ctx.fillStyle = grad;
  roundedRect(ctx, x, y, Math.max(18, w * share), 18, 9);
  ctx.fill();
  ctx.font = '700 12px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText('GUARD', x + 4, y + 36);
  ctx.fillText('DRAW', x + w * 0.42, y + 36);
  ctx.fillText('TAKE-OUT', x + w - 66, y + 36);
  // Turn indicator: which hand, and how much.
  const spin = state.aim.spin;
  ctx.font = '800 14px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  const hand = spin < -0.08 ? '◀ in-turn' : spin > 0.08 ? 'out-turn ▶' : 'no turn';
  ctx.fillText(`TURN ${hand} ${Math.abs(spin).toFixed(1)}`, x, y + 58);
}

function drawSweepMeter(ctx, state, time) {
  const x = 585; const y = 632; const w = 275;
  ctx.textAlign = 'left';
  ctx.font = '800 15px Arial, sans-serif';
  ctx.fillStyle = state.sweeping > 0.05 ? '#7df0d4' : '#ffd166';
  ctx.fillText(state.sweeping > 0.05 ? 'SWEEPING — holding the line!' : 'HOLD MOUSE / SPACE TO SWEEP', x, y - 8);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  roundedRect(ctx, x, y, w, 18, 9);
  ctx.fill();
  ctx.fillStyle = '#19b8a6';
  roundedRect(ctx, x, y, Math.max(0, w * clamp(state.sweeping, 0, 1)), 18, 9);
  ctx.fill();
  ctx.font = '600 13px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText('Swept ice: farther, straighter.', x, y + 40);
}

function drawBanner(ctx, banner) {
  ctx.fillStyle = 'rgba(6,24,42,0.82)';
  const w = 560;
  roundedRect(ctx, (VIEW.width - w) / 2, 300, w, 92, 18);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '800 34px Georgia, serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(banner.title, VIEW.width / 2, 342);
  ctx.font = '600 17px Arial, sans-serif';
  ctx.fillStyle = '#9fd8e8';
  ctx.fillText(banner.sub, VIEW.width / 2, 370);
}

export { isInHouse, distanceToButton };
