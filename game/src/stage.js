// Rooftop Rumble — procedural rooftop backgrounds for the three arenas.
// Dusk: orange sunset. Midnight: full moon and stars. Dawn: sunrise rain
// on a wet roof. Windows and stars come from a seeded hash, so the scene
// is identical every frame; only the rain moves with `frame`.

import { GROUND_Y, VIEW_H, VIEW_W } from './config.js';

// Deterministic 0..1 from an integer seed. Every window, star and
// puddle is placed by this hash, so the scene is identical each frame
// and only the rain streaks move with the frame counter.
function rnd(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function skyline(ctx, baseY, color, litRatio, seedBase, windowColor) {
  let x = -20;
  let i = 0;
  while (x < VIEW_W + 40) {
    const w = 50 + rnd(seedBase + i * 3) * 90;
    const h = 90 + rnd(seedBase + i * 3 + 1) * 190;
    ctx.fillStyle = color;
    ctx.fillRect(x, baseY - h, w, h);
    // Lit windows in a loose grid.
    const cols = Math.floor(w / 18);
    const rows = Math.floor(h / 26);
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        if (rnd(seedBase + i * 97 + c * 13 + r * 7) < litRatio) {
          ctx.fillStyle = windowColor;
          ctx.fillRect(x + 6 + c * 18, baseY - h + 10 + r * 26, 9, 12);
        }
      }
    }
    x += w + 8;
    i++;
  }
}

function neonSign(ctx, colorA, colorB) {
  ctx.save();
  ctx.textAlign = 'left';
  ctx.shadowColor = colorA;
  ctx.shadowBlur = 18;
  ctx.fillStyle = colorA;
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('ROOFTOP', 96, 170);
  ctx.fillStyle = colorB;
  ctx.fillText('RUMBLE', 96, 214);
  ctx.restore();
}

function stringLights(ctx, y, color) {
  ctx.strokeStyle = 'rgba(40,30,40,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, y - 46);
  ctx.quadraticCurveTo(VIEW_W / 2, y + 26, VIEW_W, y - 46);
  ctx.stroke();
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const x = t * VIEW_W;
    const yy = y - 46 + 2 * (1 - t) * t * 4 * 26 + 10;
    ctx.fillStyle = i % 3 === 0 ? color : '#ffd94f';
    ctx.beginPath();
    ctx.arc(x, yy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function rooftopFloor(ctx, floorColor, tileColor, edgeColor) {
  ctx.fillStyle = floorColor;
  ctx.fillRect(0, GROUND_Y, VIEW_W, VIEW_H - GROUND_Y);
  ctx.strokeStyle = tileColor;
  ctx.lineWidth = 1;
  for (let x = 0; x <= VIEW_W; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y);
    ctx.lineTo(x - 24, VIEW_H);
    ctx.stroke();
  }
  for (let y = GROUND_Y + 28; y < VIEW_H; y += 30) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(VIEW_W, y);
    ctx.stroke();
  }
  // Neon edge along the roof lip.
  ctx.save();
  ctx.shadowColor = edgeColor;
  ctx.shadowBlur = 12;
  ctx.fillStyle = edgeColor;
  ctx.fillRect(0, GROUND_Y - 4, VIEW_W, 5);
  ctx.restore();
}

function setDressing(ctx, palette) {
  // Lantern on a pole at the left, AC box + vent at the right.
  ctx.fillStyle = '#3a2f3a';
  ctx.fillRect(58, 470, 6, 130);
  ctx.fillStyle = palette.lantern;
  ctx.beginPath();
  ctx.arc(61, 462, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4a4a58';
  ctx.fillRect(1150, 520, 90, 80);
  ctx.fillStyle = '#33333f';
  for (let i = 0; i < 4; i++) ctx.fillRect(1160, 532 + i * 16, 70, 6);
  ctx.fillStyle = '#55555f';
  ctx.fillRect(1060, 556, 60, 44);
  ctx.fillStyle = '#2c2c34';
  ctx.fillRect(1070, 566, 40, 24);
}

function drawDusk(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  sky.addColorStop(0, '#2b1b4d');
  sky.addColorStop(0.45, '#7a2d5e');
  sky.addColorStop(0.8, '#e2603a');
  sky.addColorStop(1, '#ffb347');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, GROUND_Y);
  // Low sun.
  ctx.save();
  ctx.shadowColor = '#ff9a3d';
  ctx.shadowBlur = 60;
  ctx.fillStyle = '#ffd27a';
  ctx.beginPath();
  ctx.arc(1010, 420, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  skyline(ctx, GROUND_Y, '#3d2350', 0.22, 11, '#ffd27a');
  skyline(ctx, GROUND_Y, '#241536', 0.3, 57, '#ffb347');
  neonSign(ctx, '#ff7a2f', '#ff4fd8');
  stringLights(ctx, 300, '#ff9a3d');
  rooftopFloor(ctx, '#4b3a4d', 'rgba(255,255,255,0.08)', '#ff7a2f');
  setDressing(ctx, { lantern: '#ffb347' });
}

function drawMidnight(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  sky.addColorStop(0, '#050914');
  sky.addColorStop(0.6, '#0e1e42');
  sky.addColorStop(1, '#1d3a66');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, GROUND_Y);
  // Stars.
  for (let i = 0; i < 90; i++) {
    const x = rnd(i * 7 + 3) * VIEW_W;
    const y = rnd(i * 7 + 9) * 380;
    ctx.fillStyle = `rgba(255,255,255,${0.35 + rnd(i * 7 + 5) * 0.6})`;
    ctx.fillRect(x, y, 2, 2);
  }
  // Full moon with craters.
  ctx.save();
  ctx.shadowColor = '#dfe9ff';
  ctx.shadowBlur = 50;
  ctx.fillStyle = '#eef3ff';
  ctx.beginPath();
  ctx.arc(1020, 150, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(180,195,220,0.5)';
  for (const [cx, cy, r] of [[1000, 130, 10], [1042, 168, 13], [1012, 178, 7]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  skyline(ctx, GROUND_Y, '#0d1730', 0.4, 23, '#cfe6ff');
  skyline(ctx, GROUND_Y, '#070d1d', 0.5, 71, '#9fd8ff');
  neonSign(ctx, '#4fd2ff', '#ff4fd8');
  stringLights(ctx, 300, '#4fd2ff');
  rooftopFloor(ctx, '#2c3040', 'rgba(255,255,255,0.06)', '#4fd2ff');
  setDressing(ctx, { lantern: '#9fd8ff' });
}

function drawDawn(ctx, frame) {
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  sky.addColorStop(0, '#3d2b63');
  sky.addColorStop(0.45, '#a34d7e');
  sky.addColorStop(0.75, '#e07a5f');
  sky.addColorStop(1, '#ffcf6e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, GROUND_Y);
  // Low sunrise at the left.
  ctx.save();
  ctx.shadowColor = '#ffcf6e';
  ctx.shadowBlur = 55;
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(210, 470, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  skyline(ctx, GROUND_Y, '#5a3a5e', 0.18, 31, '#ffe9a8');
  skyline(ctx, GROUND_Y, '#3a2440', 0.24, 83, '#ffd27a');
  neonSign(ctx, '#ffcf6e', '#ff7a9e');
  stringLights(ctx, 300, '#ffcf6e');
  rooftopFloor(ctx, '#41344a', 'rgba(255,255,255,0.07)', '#ffcf6e');
  // Wet floor: puddle glints.
  for (let i = 0; i < 12; i++) {
    const x = 60 + rnd(i * 11 + 2) * 1160;
    const y = GROUND_Y + 18 + rnd(i * 11 + 6) * 84;
    ctx.fillStyle = 'rgba(255,230,160,0.16)';
    ctx.beginPath();
    ctx.ellipse(x, y, 34 + rnd(i * 11 + 8) * 30, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  setDressing(ctx, { lantern: '#ffcf6e' });
  // Rain: 70 diagonal streaks drifting with the frame counter.
  ctx.strokeStyle = 'rgba(220,230,255,0.4)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 70; i++) {
    const speed = 9 + rnd(i * 5 + 1) * 6;
    const x = (rnd(i * 5 + 3) * (VIEW_W + 200) + frame * speed * 0.55) % (VIEW_W + 200) - 100;
    const y = (rnd(i * 5 + 7) * VIEW_H + frame * speed) % VIEW_H;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 7, y + 16);
    ctx.stroke();
  }
}

export function drawStage(ctx, frame, stageId) {
  if (stageId === 'midnight') drawMidnight(ctx);
  else if (stageId === 'dawn') drawDawn(ctx, frame);
  else drawDusk(ctx);
}
