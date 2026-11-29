// Rooftop Rumble — HUD: health bars with ghost drain, timer, round pips,
// meters, combo counters, banners, the in-game move list and the
// training-mode panels.

import { COMBO_WINDOW, VIEW_H, VIEW_W, fighterDef, stageDef } from './config.js';
import { movesFor } from './moves.js';

function bar(ctx, x, y, w, h, frac, color, ghostFrac, ghostColor, flip) {
  ctx.fillStyle = 'rgba(10,10,16,0.8)';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = '#3a0d12';
  ctx.fillRect(x, y, w, h);
  const gw = Math.max(0, w * ghostFrac);
  const fw = Math.max(0, w * frac);
  ctx.fillStyle = ghostColor;
  if (flip) ctx.fillRect(x + w - gw, y, gw, h);
  else ctx.fillRect(x, y, gw, h);
  ctx.fillStyle = color;
  if (flip) ctx.fillRect(x + w - fw, y, fw, h);
  else ctx.fillRect(x, y, fw, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
}

function pips(ctx, x, y, won) {
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = i < won ? '#ffd94f' : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(x + i * 22, y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

export function drawHUD(ctx, game) {
  const { p1, p2 } = game;
  const d1 = fighterDef(p1.id);
  const d2 = fighterDef(p2.id);
  // Health bars.
  bar(ctx, 40, 36, 520, 22, p1.hp / 100, '#ff3b30', p1.hpShown / 100, '#ffb3ad', false);
  bar(ctx, 720, 36, 520, 22, p2.hp / 100, '#ff3b30', p2.hpShown / 100, '#ffb3ad', true);
  // Names + round pips.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${d1.name}  (${d1.fullName})`, 40, 26);
  ctx.textAlign = 'right';
  ctx.fillText(`(${d2.fullName})  ${d2.name}`, 1240, 26);
  pips(ctx, 40, 74, p1.roundsWon);
  pips(ctx, 1196, 74, p2.roundsWon);
  // Timer.
  const secs = Math.max(0, Math.ceil(game.timerFrames / 60));
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(secs), 640, 66);
  // Mode + round + stage tag.
  const mode = game.mode === 'cpu' ? 'VS CPU' : '2 PLAYERS';
  const tag = game.state === 'training'
    ? `TRAINING • ${stageDef(game.stageId).name}`
    : `${mode} • ROUND ${game.round} • ${stageDef(game.stageId).name}`;
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(tag, 640, 92);
  // Meters: bar at 668-684, label below it so the frame never covers it.
// (An earlier version drew the label at the bar's top edge and the frame
// painted over it — caught on a screenshot, fixed by moving it down.)
  bar(ctx, 40, 668, 520, 16, p1.meter / 100, '#4fd2ff', p1.meter / 100, '#4fd2ff', false);
  bar(ctx, 720, 668, 520, 16, p2.meter / 100, '#4fd2ff', p2.meter / 100, '#4fd2ff', true);
  ctx.font = 'bold 12px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.textAlign = 'left';
  ctx.fillText('METER', 40, 702);
  ctx.textAlign = 'right';
  ctx.fillText('METER', 1240, 702);
  // Combo counters under each health bar.
  for (const [who, x, align] of [[game.combo.p1, 40, 'left'], [game.combo.p2, 1240, 'right']]) {
    if (who.count >= 2) {
      ctx.textAlign = align;
      ctx.font = 'bold 26px sans-serif';
      ctx.fillStyle = '#ffd94f';
      ctx.shadowColor = '#ff7a2f';
      ctx.shadowBlur = 10;
      ctx.fillText(`${who.count} HITS!`, x, 118);
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,217,79,0.35)';
      const bw = 160 * Math.max(0, who.timer / COMBO_WINDOW);
      if (align === 'left') ctx.fillRect(x, 124, bw, 5);
      else ctx.fillRect(x - bw, 124, bw, 5);
    }
  }
  // Banner.
  if (game.banner) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 72px sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = game.banner.color ?? '#ffffff';
    ctx.fillText(game.banner.title, 640, 330);
    ctx.shadowBlur = 0;
    if (game.banner.sub) {
      ctx.font = 'bold 22px sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillText(game.banner.sub, 640, 372);
    }
  }
  // Pause veil.
  if (game.paused && !game.showMoves) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', 640, 340);
    ctx.font = '20px sans-serif';
    ctx.fillText('P resume  •  H move list  •  Esc menu', 640, 380);
  }
}

// The move list: three columns — P1 controls, P1 move table with damage
// and startup frames, P2 controls + gamepad — plus parry/combo tips.
// Labels are kept short so columns never collide.
export function drawMoveList(ctx) {
  ctx.fillStyle = 'rgba(8,8,16,0.92)';
  ctx.fillRect(140, 60, 1000, 600);
  ctx.strokeStyle = '#ff7a2f';
  ctx.lineWidth = 3;
  ctx.strokeRect(140, 60, 1000, 600);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText('MOVE LIST', 640, 116);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('Frame data at 60 steps per second  •  hold back to block', 640, 146);

  const col1 = 180;
  const col2 = 520;
  const col3 = 880;
  ctx.textAlign = 'left';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillStyle = '#ff7a2f';
  ctx.fillText('PLAYER 1', col1, 190);
  ctx.fillStyle = '#4fd2ff';
  ctx.fillText('MOVES — P1', col2, 190);
  ctx.fillStyle = '#ffd94f';
  ctx.fillText('PLAYER 2 + GAMEPAD', col3, 190);

  ctx.font = '17px sans-serif';
  ctx.fillStyle = '#ffffff';
  const p1rows = [
    ['Move', 'A / D'], ['Jump', 'W'], ['Crouch', 'S'],
    ['Jab', 'F'], ['Heavy', 'G'], ['Sweep', 'H'], ['Special', 'J'],
  ];
  p1rows.forEach(([label, key], i) => {
    ctx.fillText(label, col1, 224 + i * 34);
    ctx.textAlign = 'right';
    ctx.fillText(key, col1 + 190, 224 + i * 34);
    ctx.textAlign = 'left';
  });

  const moves = movesFor('ember');
  const order = ['light', 'light2', 'finisher', 'heavy', 'kick', 'special'];
  const notes = {
    light: 'chain 1', light2: 'chain 2', finisher: 'chain 3',
    heavy: '', kick: 'knockdown', special: '50 meter',
  };
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText('MOVE', col2, 224);
  ctx.fillText('DMG', col2 + 170, 224);
  ctx.fillText('START', col2 + 240, 224);
  ctx.font = '17px sans-serif';
  ctx.fillStyle = '#ffffff';
  order.forEach((key, i) => {
    const m = moves[key];
    const y = 258 + i * 34;
    ctx.fillText(`${m.label} — ${notes[key]}`, col2, y);
    ctx.fillText(String(m.damage), col2 + 170, y);
    ctx.fillText(`${m.startup}f`, col2 + 240, y);
  });

  const p2rows = [
    ['Move', '← / →'], ['Jump', '↑'], ['Crouch', '↓'],
    ['Jab', ','], ['Heavy', '.'], ['Sweep', '/'], ['Special', 'R-Shift'],
    ['Pad move', 'Stick / D-pad'], ['Pad attack', 'X / □ / ○'],
    ['Pad special', '△'], ['Pad block', 'L1 / R1'],
  ];
  p2rows.forEach(([label, key], i) => {
    ctx.fillText(label, col3, 224 + i * 34);
    ctx.textAlign = 'right';
    ctx.fillText(key, col3 + 230, 224 + i * 34);
    ctx.textAlign = 'left';
  });

  ctx.textAlign = 'center';
  ctx.font = '17px sans-serif';
  ctx.fillStyle = '#ffd94f';
  ctx.fillText('Parry: block within 12 frames of a hit — no damage, attacker staggers, +15 meter.', 640, 620);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText('Combo: Jab → Cross → Finisher.  T changes stage.  4 opens Training mode.', 640, 650);
}

// Training mode panels: last-move readout, dummy mode, controls.
export function drawTrainingHUD(ctx, game) {
  const { p1, p2, training } = game;
  // Health + meter (same bars as the fight HUD, no timer/rounds).
  bar(ctx, 40, 36, 520, 22, p1.hp / 100, '#ff3b30', p1.hpShown / 100, '#ffb3ad', false);
  bar(ctx, 720, 36, 520, 22, p2.hp / 100, '#ff3b30', p2.hpShown / 100, '#ffb3ad', true);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${fighterDef(p1.id).name}`, 40, 26);
  ctx.textAlign = 'right';
  ctx.fillText(`${fighterDef(p2.id).name} (DUMMY)`, 1240, 26);
  bar(ctx, 40, 668, 520, 16, p1.meter / 100, '#4fd2ff', p1.meter / 100, '#4fd2ff', false);
  bar(ctx, 720, 668, 520, 16, p2.meter / 100, '#4fd2ff', p2.meter / 100, '#4fd2ff', true);
  ctx.font = 'bold 12px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.textAlign = 'left';
  ctx.fillText('METER', 40, 702);
  ctx.textAlign = 'right';
  ctx.fillText('METER', 1240, 702);
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(`TRAINING • ${stageDef(game.stageId).name}`, 640, 92);

  // Title + two short subtitle lines, clear of the neon sign.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText('TRAINING MODE', 640, 150);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText('No timer, no rounds — the dummy never attacks.', 640, 182);
  ctx.fillText('Practice combos, parries and spacing freely.', 640, 208);

  // LAST MOVE panel.
  ctx.fillStyle = 'rgba(8,8,16,0.85)';
  ctx.fillRect(330, 250, 300, 150);
  ctx.strokeStyle = '#ff7a2f';
  ctx.lineWidth = 2;
  ctx.strokeRect(330, 250, 300, 150);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ff7a2f';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('LAST MOVE', 350, 280);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px sans-serif';
  const last = training.lastMove;
  if (last) {
    ctx.fillText(`${last.label}`, 350, 314);
    ctx.font = '17px sans-serif';
    ctx.fillText(`${last.damage} dmg  •  ${last.startup}f startup`, 350, 342);
    ctx.fillText(`Result: ${last.result}`, 350, 370);
  } else {
    ctx.fillText('Land a hit to see', 350, 314);
    ctx.fillText('its frame data here.', 350, 342);
  }

  // DUMMY panel.
  ctx.fillStyle = 'rgba(8,8,16,0.85)';
  ctx.fillRect(650, 250, 300, 150);
  ctx.strokeStyle = '#4fd2ff';
  ctx.strokeRect(650, 250, 300, 150);
  ctx.fillStyle = '#4fd2ff';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('DUMMY', 670, 280);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px sans-serif';
  const modeText = { still: 'STILL — stands idle', block: 'BLOCK — holds guard', jump: 'JUMP — hops in place' }[training.dummyMode];
  ctx.fillText(modeText, 670, 314);
  ctx.font = '17px sans-serif';
  ctx.fillText('Press B to cycle the mode.', 670, 342);
  ctx.fillText('The dummy heals at 0 HP.', 670, 370);

  // Combo counter.
  if (game.combo.p1.count >= 2) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillStyle = '#ffd94f';
    ctx.fillText(`${game.combo.p1.count} HITS!`, 640, 450);
  }

  // Footer controls.
  ctx.textAlign = 'center';
  ctx.font = '18px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('B cycle dummy  •  R reset positions  •  Esc back to title', 640, 690);
}
