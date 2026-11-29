// hud.js — health bars with ghost drain, timer, round pips, meters,
// combo counters, fighter names and the big center banners
// (ROUND n, FIGHT!, K.O.!).

import { COMBO_WINDOW_FRAMES, FIGHTERS, MAX_HP, MAX_METER, stageDef, VIEW_W } from './config.js';
import { movesFor } from './moves.js';

const BAR_W = 480;
const BAR_H = 26;
const BAR_Y = 28;

function drawHealthBar(ctx, x, y, w, hp, hpShown, flip, color, ghostColor) {
  // Frame.
  ctx.fillStyle = 'rgba(8, 6, 18, 0.85)';
  ctx.fillRect(x - 3, y - 3, w + 6, BAR_H + 6);
  // Empty track.
  ctx.fillStyle = '#3a0d16';
  ctx.fillRect(x, y, w, BAR_H);
  // Ghost (recently lost health, drains toward the real value).
  const shownFrac = Math.max(0, hpShown / MAX_HP);
  const hpFrac = Math.max(0, hp / MAX_HP);
  ctx.fillStyle = ghostColor;
  if (flip) ctx.fillRect(x + w * (1 - shownFrac), y, w * shownFrac, BAR_H);
  else ctx.fillRect(x, y, w * shownFrac, BAR_H);
  // Real health.
  ctx.fillStyle = color;
  if (flip) ctx.fillRect(x + w * (1 - hpFrac), y, w * hpFrac, BAR_H);
  else ctx.fillRect(x, y, w * hpFrac, BAR_H);
  // Segment ticks.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  for (let i = 1; i < 4; i++) {
    ctx.fillRect(x + (w / 4) * i - 1, y, 2, BAR_H);
  }
}

function drawMeter(ctx, x, y, w, meter, alignRight, color) {
  ctx.fillStyle = 'rgba(8, 6, 18, 0.85)';
  ctx.fillRect(x - 2, y - 2, w + 4, 16);
  ctx.fillStyle = '#12203a';
  ctx.fillRect(x, y, w, 12);
  const frac = Math.max(0, meter / MAX_METER);
  const ready = meter >= 50;
  ctx.fillStyle = ready ? color : '#4a7fb5';
  if (alignRight) ctx.fillRect(x + w * (1 - frac), y, w * frac, 12);
  else ctx.fillRect(x, y, w * frac, 12);
  if (ready) {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 2, y - 2, w + 4, 16);
    ctx.restore();
  }
}

function drawPips(ctx, cx, y, won, color) {
  for (let i = 0; i < 2; i++) {
    ctx.beginPath();
    ctx.arc(cx + (i - 0.5) * 26, y, 8, 0, Math.PI * 2);
    if (i < won) {
      ctx.fillStyle = color;
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

/** "3 HITS!" plus a draining timer bar, under one side's health bar. */
function drawCombo(ctx, x, y, alignRight, combo) {
  if (combo.count < 2) return;
  ctx.save();
  ctx.textAlign = alignRight ? 'right' : 'left';
  ctx.shadowColor = '#ffd166';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 26px system-ui, sans-serif';
  ctx.fillText(`${combo.count} HITS!`, x, y);
  ctx.restore();
  // Timer bar: the combo dies when this runs out.
  const w = 120;
  const frac = Math.max(0, combo.timer / COMBO_WINDOW_FRAMES);
  const bx = alignRight ? x - w : x;
  ctx.fillStyle = 'rgba(8, 6, 18, 0.85)';
  ctx.fillRect(bx - 1, y + 6, w + 2, 8);
  ctx.fillStyle = '#ffd166';
  if (alignRight) ctx.fillRect(bx + w * (1 - frac), y + 7, w * frac, 6);
  else ctx.fillRect(bx, y + 7, w * frac, 6);
}

export function drawHUD(ctx, game) {
  const { p1, p2 } = game;
  const midX = VIEW_W / 2;

  // Health bars.
  drawHealthBar(ctx, 40, BAR_Y, BAR_W, p1.hp, p1.hpShown, false, '#ff3b4e', '#ffb3ba');
  drawHealthBar(ctx, VIEW_W - 40 - BAR_W, BAR_Y, BAR_W, p2.hp, p2.hpShown, true, '#ff3b4e', '#ffb3ba');

  // Names + round pips under the bars.
  ctx.font = '800 20px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(p1.name, 44, BAR_Y + BAR_H + 26);
  ctx.textAlign = 'right';
  ctx.fillText(p2.name, VIEW_W - 44, BAR_Y + BAR_H + 26);
  drawPips(ctx, 300, BAR_Y + BAR_H + 20, p1.roundsWon, '#ffd166');
  drawPips(ctx, VIEW_W - 300, BAR_Y + BAR_H + 20, p2.roundsWon, '#ffd166');

  // Combo counters under the names.
  drawCombo(ctx, 44, BAR_Y + BAR_H + 58, false, game.combo.p1);
  drawCombo(ctx, VIEW_W - 44, BAR_Y + BAR_H + 58, true, game.combo.p2);

  // Timer in the middle.
  const seconds = Math.max(0, Math.ceil(game.timerFrames / 60));
  ctx.save();
  ctx.fillStyle = 'rgba(8, 6, 18, 0.85)';
  ctx.beginPath();
  ctx.arc(midX, BAR_Y + BAR_H / 2, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = seconds <= 10 ? '#ff3b4e' : '#ffd166';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = seconds <= 10 ? '#ff6b7a' : '#ffffff';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(seconds), midX, BAR_Y + BAR_H / 2 + 1);
  ctx.restore();

  // Meters at the bottom corners. Labels sit below the bars so the bar
  // frame never covers the text.
  ctx.textAlign = 'left';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillStyle = '#9be7ff';
  ctx.fillText('METER', 40, 702);
  ctx.textAlign = 'right';
  ctx.fillText('METER', VIEW_W - 40, 702);
  drawMeter(ctx, 40, 668, 300, p1.meter, false, '#37c8ff');
  drawMeter(ctx, VIEW_W - 340, 668, 300, p2.meter, true, '#37c8ff');
  if (p1.meter >= 50) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8ef1ff';
    ctx.fillText('SPECIAL READY — J', 350, 680);
  }
  if (p2.meter >= 50) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#8ef1ff';
    ctx.fillText('SPECIAL READY — R-SHIFT', VIEW_W - 350, 680);
  }

  // Mode tag, small, top center under the timer — mode, round, stage.
  ctx.textAlign = 'center';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.fillText(`${game.mode === 'cpu' ? 'VS CPU' : '2 PLAYERS'}  •  ROUND ${game.round}  •  ${stageDef(game.stageId).name}`, midX, BAR_Y + BAR_H + 44);

  // Center banner (ROUND n / FIGHT! / K.O.! / winner).
  const banner = game.banner;
  if (banner) {
    const t = banner.t;
    const scaleIn = t < 12 ? 0.6 + (t / 12) * 0.4 : 1;
    const alpha = banner.hold && t > banner.hold ? Math.max(0, 1 - (t - banner.hold) / 20) : 1;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.translate(VIEW_W / 2, 300);
    ctx.scale(scaleIn, scaleIn);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = banner.glow || '#ff2e88';
    ctx.shadowBlur = 30;
    ctx.font = '900 84px system-ui, sans-serif';
    ctx.fillStyle = banner.color || '#ffffff';
    ctx.fillText(banner.title, 0, 0);
    if (banner.sub) {
      ctx.shadowBlur = 12;
      ctx.font = '700 26px system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(banner.sub, 0, 62);
    }
    ctx.restore();
  }
}

/** The in-game move list: controls for both players + the gamepad, and
 * the full move table for player 1's fighter (damage / startup frames).
 * Drawn as a full-screen overlay — over the title screen, or over a
 * paused fight. */
export function drawMoveList(ctx, game) {
  const f1 = FIGHTERS[game.p1.id];
  const f2 = FIGHTERS[game.p2.id];
  const moves = movesFor(game.p1.id);
  ctx.save();
  ctx.fillStyle = 'rgba(8, 6, 18, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, 720);
  // Panel.
  ctx.fillStyle = 'rgba(14, 10, 30, 0.96)';
  ctx.strokeStyle = '#37c8ff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(90, 36, 1100, 648, 18);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText('MOVE LIST', VIEW_W / 2, 98);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText(`${f1.name}  vs  ${f2.name}   •   press 3 / H / Esc to close`, VIEW_W / 2, 130);

  const colY = 168;
  const rowH = 30;
  const label = (x, y, text, color = '#ffffff') => {
    ctx.textAlign = 'left';
    ctx.fillStyle = color;
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText(text, x, y);
  };
  const head = (x, y, text, color) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = color;
    ctx.font = '900 20px system-ui, sans-serif';
    ctx.fillText(text, x, y);
  };

  // Column A: player 1 keyboard.
  head(130, colY, `PLAYER 1 — ${f1.name}`, '#ff7b24');
  const p1rows = [
    ['A / D', 'Move (hold away: block)'],
    ['W', 'Jump'],
    ['S', 'Crouch'],
    ['F', 'Jab (light)'],
    ['G', 'Heavy'],
    ['H', 'Sweep — knockdown'],
    ['J', 'Special — 50 meter'],
    ['P', 'Pause'],
  ];
  p1rows.forEach(([key, text], i) => {
    const y = colY + 34 + i * rowH;
    label(130, y, key, '#ffd166');
    label(190, y, text);
  });

  // Column B: the move table for player 1's fighter.
  head(480, colY, `MOVES — ${f1.name}`, '#ffd166');
  const order = ['light', 'light2', 'finisher', 'heavy', 'kick', 'special'];
  const notes = {
    light: 'Jab — chain 1',
    light2: 'Cross — chain 2',
    finisher: 'Finisher — chain 3',
    heavy: 'Heavy',
    kick: 'Sweep — knockdown',
    special: 'Special — 50 meter',
  };
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillText('MOVE', 480, colY + 34);
  ctx.fillText('DMG', 700, colY + 34);
  ctx.fillText('START', 760, colY + 34);
  order.forEach((key, i) => {
    const m = moves[key];
    const y = colY + 62 + i * rowH;
    label(480, y, notes[key]);
    label(700, y, String(m.damage), '#ffd166');
    label(760, y, `${m.startup}f`);
  });
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('Light x3 chains Jab → Cross → Finisher', 480, colY + 62 + order.length * rowH + 8);
  ctx.fillText('(knockdown). Frame data shown for ' + f1.name + ' —', 480, colY + 62 + order.length * rowH + 30);
  ctx.fillText('timing differs slightly per fighter.', 480, colY + 62 + order.length * rowH + 52);

  // Column C: player 2 keyboard + gamepad.
  head(880, colY, `PLAYER 2 — ${f2.name}`, '#37c8ff');
  const p2rows = [
    ['← / →', 'Move (hold away: block)'],
    ['↑', 'Jump'],
    ['↓', 'Crouch'],
    [',', 'Jab (light)'],
    ['.', 'Heavy'],
    ['/', 'Sweep — knockdown'],
    ['R-Shift', 'Special — 50 meter'],
  ];
  p2rows.forEach(([key, text], i) => {
    const y = colY + 34 + i * rowH;
    label(880, y, key, '#8ef1ff');
    label(950, y, text);
  });
  const gpY = colY + 34 + p2rows.length * rowH + 26;
  head(880, gpY, 'GAMEPAD', '#7dff9b');
  // Six rows, tight spacing: the panel ends at y 684 and the tips sit at
  // 620, so the list must end by ~600. The Back button is covered by the
  // tips line below instead of a row of its own.
  const gpRows = [
    ['Stick/D-pad', 'Move'],
    ['X / A', 'Jab'],
    ['B / O', 'Heavy'],
    ['X / □', 'Sweep'],
    ['Y / △', 'Special'],
    ['LB / RB', 'Block'],
  ];
  gpRows.forEach(([key, text], i) => {
    const y = gpY + 28 + i * 24;
    label(880, y, key, '#7dff9b');
    label(1000, y, text);
  });

  // Tips along the bottom.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText('Hold AWAY from your foe to block  •  Block just before impact to PARRY — no damage, attacker staggers, +15 meter', VIEW_W / 2, 620);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText('Special costs 50 meter  •  P pause  •  M mute  •  R rematch  •  T changes the stage  •  4 opens Training mode', VIEW_W / 2, 650);
  ctx.restore();
}

/** Training-mode overlay: health + meters, the live combo, a "last move"
 * panel (move name, damage, startup frames), the dummy's current mode,
 * and the training controls along the bottom. The fight has no timer and
 * no rounds here — the dummy cannot be KO'd, so the panel says so. */
export function drawTrainingHUD(ctx, game) {
  const { p1, p2 } = game;
  const training = game.training || { dummyMode: 'still', lastMove: null };

  // Health bars + names (same bars as a real fight).
  drawHealthBar(ctx, 40, BAR_Y, BAR_W, p1.hp, p1.hpShown, false, '#ff3b4e', '#ffb3ba');
  drawHealthBar(ctx, VIEW_W - 40 - BAR_W, BAR_Y, BAR_W, p2.hp, p2.hpShown, true, '#ff3b4e', '#ffb3ba');
  ctx.font = '800 20px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(p1.name, 44, BAR_Y + BAR_H + 26);
  ctx.textAlign = 'right';
  ctx.fillText(`${p2.name}  (DUMMY)`, VIEW_W - 44, BAR_Y + BAR_H + 26);
  drawCombo(ctx, 44, BAR_Y + BAR_H + 58, false, game.combo.p1);

  // Meters at the bottom corners.
  ctx.textAlign = 'left';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillStyle = '#9be7ff';
  ctx.fillText('METER', 40, 702);
  ctx.textAlign = 'right';
  ctx.fillText('METER', VIEW_W - 40, 702);
  drawMeter(ctx, 40, 668, 300, p1.meter, false, '#37c8ff');
  drawMeter(ctx, VIEW_W - 340, 668, 300, p2.meter, true, '#37c8ff');

  // Mode tag, top center under the timer spot.
  ctx.textAlign = 'center';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.fillText(`TRAINING  •  ${stageDef(game.stageId).name}`, VIEW_W / 2, BAR_Y + BAR_H + 44);

  // Big TRAINING label, center top. The subtitle is split into two short
  // lines so neither reaches the stage's neon sign in the top-left
  // corner, and both stay above the side panels (which start at y 220).
  ctx.textAlign = 'center';
  ctx.save();
  ctx.shadowColor = '#37c8ff';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#d9f6ff';
  ctx.font = '900 40px system-ui, sans-serif';
  ctx.fillText('TRAINING MODE', VIEW_W / 2, 150);
  ctx.restore();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText('No timer, no rounds — the dummy cannot be KO’d.', VIEW_W / 2, 182);
  ctx.fillText('Practice combos, parries and specials.', VIEW_W / 2, 208);

  // Last-move panel (left): what you just landed, with frame data.
  const panel = (x, w, title, color) => {
    ctx.fillStyle = 'rgba(14, 10, 30, 0.88)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, 220, w, 150, 14);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = color;
    ctx.font = '900 19px system-ui, sans-serif';
    ctx.fillText(title, x + 20, 252);
  };
  panel(40, 430, 'LAST MOVE', '#ffd166');
  const lm = training.lastMove;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 24px system-ui, sans-serif';
  if (lm) {
    ctx.fillText(lm.label, 60, 292);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText(`Damage ${lm.damage}  •  Startup ${lm.startup}f`, 60, 324);
    ctx.fillText(lm.result === 'blocked' ? 'Blocked — chip only' : lm.result === 'parried' ? 'Parried!' : 'Clean hit', 60, 350);
  } else {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText('Land a hit to see its', 60, 292);
    ctx.fillText('damage and startup frames.', 60, 318);
  }

  // Dummy panel (right): what the dummy is doing right now.
  panel(810, 430, 'DUMMY', '#7dff9b');
  const modeText = {
    still: 'STILL — stands and takes it',
    block: 'BLOCK — holds its guard',
    jump: 'JUMP — hops in place',
  }[training.dummyMode] || 'STILL';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillText(training.dummyMode.toUpperCase(), 830, 292);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText(modeText.split(' — ')[1] || '', 830, 324);
  ctx.fillText('Press B to change the dummy.', 830, 350);

  // Controls along the bottom.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText('B — change dummy   •   R — reset positions   •   Esc — back to menu', VIEW_W / 2, 620);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText('Chain light attacks for combos  •  Hold away to block  •  Block just before impact to parry', VIEW_W / 2, 650);
}

