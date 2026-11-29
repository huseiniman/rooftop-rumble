// stage.js — the procedural neon rooftop at dusk. Everything is drawn
// from code: a gradient sky, a low sun, two skyline layers with lit
// windows, the tiled rooftop floor with a neon edge, a glowing neon sign,
// string lights, paper lanterns, and an AC unit with a vent.
// Window placement uses a deterministic hash so the scene never flickers.

import { GROUND_Y, VIEW_H, VIEW_W } from './config.js';

/** Deterministic 0..1 hash of an integer, stable across frames. */
function hash(n) {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

function drawSkyline(ctx, baseY, color, litRatio, seedBase, winW, winH, gapX) {
  ctx.fillStyle = color;
  let x = -20;
  let i = 0;
  while (x < VIEW_W + 40) {
    const w = 46 + hash(seedBase + i) * 70;
    const h = 60 + hash(seedBase + i + 500) * 170;
    ctx.fillRect(x, baseY - h, w, h);
    // Antenna on some towers.
    if (hash(seedBase + i + 900) > 0.72) {
      ctx.fillRect(x + w / 2 - 1.5, baseY - h - 26, 3, 26);
      ctx.fillStyle = '#ff5a5a';
      ctx.beginPath();
      ctx.arc(x + w / 2, baseY - h - 28, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
    }
    // Lit windows.
    const cols = Math.max(2, Math.floor(w / gapX));
    const rows = Math.max(3, Math.floor(h / (winH + 12)));
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        if (hash(seedBase + i * 31 + c * 7 + r * 13) < litRatio) {
          ctx.fillStyle = hash(seedBase + i + c + r) > 0.5 ? '#ffd166' : '#9be7ff';
          ctx.fillRect(x + 8 + c * gapX, baseY - h + 10 + r * (winH + 12), winW, winH);
        }
      }
    }
    ctx.fillStyle = color;
    x += w + 8;
    i++;
  }
}

/** Draw the arena for `stageId` ('dusk', 'midnight' or 'dawn'). The three
 * stages share the same floor line and walls — only sky, lights and
 * dressing differ, so gameplay is identical on any one. */
export function drawStage(ctx, frame, stageId = 'dusk') {
  if (stageId === 'midnight') return drawStageNight(ctx, frame);
  if (stageId === 'dawn') return drawStageDawn(ctx, frame);
  // --- Dusk sky -------------------------------------------------------
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  sky.addColorStop(0, '#1b1040');
  sky.addColorStop(0.45, '#57204e');
  sky.addColorStop(0.75, '#c65a3c');
  sky.addColorStop(1, '#ff9a52');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, GROUND_Y + 2);

  // --- Low sun with a soft halo ---------------------------------------
  // A few early stars up high, where the sky is already dark.
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 40; i++) {
    const sx = hash(i + 1000) * VIEW_W;
    const sy = hash(i + 2000) * 150;
    ctx.globalAlpha = 0.25 + hash(i + 3000) * 0.55;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
  const sunX = 980;
  const sunY = 330;
  const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 150);
  halo.addColorStop(0, 'rgba(255, 214, 120, 0.85)');
  halo.addColorStop(0.4, 'rgba(255, 150, 80, 0.35)');
  halo.addColorStop(1, 'rgba(255, 150, 80, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 150, sunY - 150, 300, 300);
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 52, 0, Math.PI * 2);
  ctx.fill();

  // --- Skylines ---------------------------------------------------------
  drawSkyline(ctx, GROUND_Y, '#3a2358', 0.22, 11, 7, 9, 16);
  drawSkyline(ctx, GROUND_Y, '#241640', 0.34, 77, 8, 10, 18);

  // --- Rooftop floor ----------------------------------------------------
  const floor = ctx.createLinearGradient(0, GROUND_Y, 0, VIEW_H);
  floor.addColorStop(0, '#4a4458');
  floor.addColorStop(0.25, '#37324a');
  floor.addColorStop(1, '#211d2e');
  ctx.fillStyle = floor;
  ctx.fillRect(0, GROUND_Y, VIEW_W, VIEW_H - GROUND_Y);
  // Tile seams.
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= VIEW_W; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y);
    ctx.lineTo(x - 24, VIEW_H);
    ctx.stroke();
  }
  for (let y = GROUND_Y + 26; y < VIEW_H; y += 30) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(VIEW_W, y);
    ctx.stroke();
  }
  // Neon edge along the roof lip, gently pulsing.
  const pulse = 0.65 + 0.35 * Math.sin(frame * 0.05);
  ctx.save();
  ctx.shadowColor = '#ff2e88';
  ctx.shadowBlur = 18 * pulse;
  ctx.strokeStyle = '#ff5da2';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y + 1);
  ctx.lineTo(VIEW_W, GROUND_Y + 1);
  ctx.stroke();
  ctx.restore();

  // --- Neon sign: ROOFTOP RUMBLE ---------------------------------------
  ctx.save();
  ctx.textAlign = 'left';
  ctx.shadowColor = '#ff2e88';
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#ffd7ec';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText('ROOFTOP', 96, 170);
  ctx.shadowColor = '#37c8ff';
  ctx.fillStyle = '#d9f6ff';
  ctx.fillText('RUMBLE', 96, 204);
  ctx.restore();

  // --- String lights across the top -------------------------------------
  ctx.save();
  ctx.strokeStyle = 'rgba(30, 20, 40, 0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(60, 96);
  ctx.quadraticCurveTo(640, 170, 1220, 96);
  ctx.stroke();
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const x = 60 + (1220 - 60) * t;
    const y = 96 + Math.sin(t * Math.PI) * 44 + 8;
    const warm = hash(i + 3) > 0.4;
    ctx.shadowColor = warm ? '#ffd166' : '#9be7ff';
    ctx.shadowBlur = 10;
    ctx.fillStyle = warm ? '#ffd166' : '#9be7ff';
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // --- Paper lanterns ----------------------------------------------------
  drawLantern(ctx, 150, 300, '#ff6b5e', frame);
  drawLantern(ctx, 1120, 290, '#ffb347', frame + 20);

  // --- AC box + vent (set dressing on the right) -------------------------
  ctx.fillStyle = '#5a5470';
  ctx.fillRect(1150, GROUND_Y - 64, 92, 64);
  ctx.fillStyle = '#453f5c';
  ctx.fillRect(1150, GROUND_Y - 64, 92, 10);
  ctx.strokeStyle = '#2c2740';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(1158, GROUND_Y - 50 + i * 12);
    ctx.lineTo(1234, GROUND_Y - 50 + i * 12);
    ctx.stroke();
  }
  // Vent pipe on the left.
  ctx.fillStyle = '#4a4458';
  ctx.fillRect(36, GROUND_Y - 46, 54, 46);
  ctx.fillStyle = '#37324a';
  ctx.fillRect(36, GROUND_Y - 46, 54, 8);
}

/** The same rooftop after dark: deep-blue night sky, a full moon, more
 * stars, and a skyline full of lit windows. Same floor, same walls. */
function drawStageNight(ctx, frame) {
  // --- Night sky --------------------------------------------------------
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  sky.addColorStop(0, '#04040f');
  sky.addColorStop(0.5, '#0a1030');
  sky.addColorStop(1, '#123a5e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, GROUND_Y + 2);

  // Stars: more of them, brighter than at dusk.
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 90; i++) {
    const sx = hash(i + 5000) * VIEW_W;
    const sy = hash(i + 6000) * 260;
    ctx.globalAlpha = 0.3 + hash(i + 7000) * 0.7;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;

  // --- Full moon with a cool halo ----------------------------------------
  const moonX = 1020;
  const moonY = 190;
  const halo = ctx.createRadialGradient(moonX, moonY, 10, moonX, moonY, 160);
  halo.addColorStop(0, 'rgba(210, 225, 255, 0.7)');
  halo.addColorStop(0.4, 'rgba(140, 170, 255, 0.25)');
  halo.addColorStop(1, 'rgba(140, 170, 255, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(moonX - 160, moonY - 160, 320, 320);
  ctx.fillStyle = '#eef2ff';
  ctx.beginPath();
  ctx.arc(moonX, moonY, 46, 0, Math.PI * 2);
  ctx.fill();
  // Craters.
  ctx.fillStyle = 'rgba(160, 175, 215, 0.55)';
  ctx.beginPath();
  ctx.arc(moonX - 14, moonY - 8, 8, 0, Math.PI * 2);
  ctx.arc(moonX + 12, moonY + 12, 6, 0, Math.PI * 2);
  ctx.arc(moonX + 16, moonY - 18, 5, 0, Math.PI * 2);
  ctx.fill();

  // --- Skylines: the city is wide awake ----------------------------------
  drawSkyline(ctx, GROUND_Y, '#1a1440', 0.5, 211, 7, 9, 16);
  drawSkyline(ctx, GROUND_Y, '#0d0a26', 0.62, 277, 8, 10, 18);

  // --- Rooftop floor (darker at night) ------------------------------------
  const floor = ctx.createLinearGradient(0, GROUND_Y, 0, VIEW_H);
  floor.addColorStop(0, '#2e2842');
  floor.addColorStop(0.25, '#241d33');
  floor.addColorStop(1, '#171226');
  ctx.fillStyle = floor;
  ctx.fillRect(0, GROUND_Y, VIEW_W, VIEW_H - GROUND_Y);
  // Tile seams.
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= VIEW_W; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y);
    ctx.lineTo(x - 24, VIEW_H);
    ctx.stroke();
  }
  for (let y = GROUND_Y + 26; y < VIEW_H; y += 30) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(VIEW_W, y);
    ctx.stroke();
  }
  // Neon edge along the roof lip, cyan at night, gently pulsing.
  const pulse = 0.65 + 0.35 * Math.sin(frame * 0.05);
  ctx.save();
  ctx.shadowColor = '#37c8ff';
  ctx.shadowBlur = 18 * pulse;
  ctx.strokeStyle = '#7de3ff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y + 1);
  ctx.lineTo(VIEW_W, GROUND_Y + 1);
  ctx.stroke();
  ctx.restore();

  // --- Neon sign: ROOFTOP RUMBLE, cyan + magenta at night -----------------
  ctx.save();
  ctx.textAlign = 'left';
  ctx.shadowColor = '#37c8ff';
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#d9f6ff';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText('ROOFTOP', 96, 170);
  ctx.shadowColor = '#ff2e88';
  ctx.fillStyle = '#ffd7ec';
  ctx.fillText('RUMBLE', 96, 204);
  ctx.restore();

  // --- String lights across the top -------------------------------------
  ctx.save();
  ctx.strokeStyle = 'rgba(10, 8, 24, 0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(60, 96);
  ctx.quadraticCurveTo(640, 170, 1220, 96);
  ctx.stroke();
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const x = 60 + (1220 - 60) * t;
    const y = 96 + Math.sin(t * Math.PI) * 44 + 8;
    const warm = hash(i + 3) > 0.4;
    ctx.shadowColor = warm ? '#ffd166' : '#9be7ff';
    ctx.shadowBlur = 10;
    ctx.fillStyle = warm ? '#ffd166' : '#9be7ff';
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // --- Paper lanterns ----------------------------------------------------
  drawLantern(ctx, 150, 300, '#ff6b5e', frame);
  drawLantern(ctx, 1120, 290, '#ffb347', frame + 20);

  // --- AC box + vent (set dressing on the right) -------------------------
  ctx.fillStyle = '#3a3450';
  ctx.fillRect(1150, GROUND_Y - 64, 92, 64);
  ctx.fillStyle = '#2c2740';
  ctx.fillRect(1150, GROUND_Y - 64, 92, 10);
  ctx.strokeStyle = '#1c1830';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(1158, GROUND_Y - 50 + i * 12);
    ctx.lineTo(1234, GROUND_Y - 50 + i * 12);
    ctx.stroke();
  }
  // Vent pipe on the left.
  ctx.fillStyle = '#332c48';
  ctx.fillRect(36, GROUND_Y - 46, 54, 46);
  ctx.fillStyle = '#241d33';
  ctx.fillRect(36, GROUND_Y - 46, 54, 8);
}

/** The same rooftop at dawn in the rain: a violet-to-gold sky, the sun
 * rising low over the skyline, diagonal rain streaks, and a wet floor
 * with puddle glints. Same floor, same walls — visual variety only. */
function drawStageDawn(ctx, frame) {
  // --- Dawn sky: violet above, rose in the middle, pale gold at the horizon.
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  sky.addColorStop(0, '#241448');
  sky.addColorStop(0.45, '#7a3a6e');
  sky.addColorStop(0.78, '#e08a7a');
  sky.addColorStop(1, '#ffd9a0');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, GROUND_Y + 2);

  // Fading stars, only a few left as the sky brightens.
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 22; i++) {
    const sx = hash(i + 8000) * VIEW_W;
    const sy = hash(i + 9000) * 140;
    ctx.globalAlpha = 0.15 + hash(i + 9500) * 0.3;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;

  // --- Rising sun, low on the left, with a warm halo -----------------------
  const sunX = 300;
  const sunY = 430;
  const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 170);
  halo.addColorStop(0, 'rgba(255, 220, 150, 0.9)');
  halo.addColorStop(0.4, 'rgba(255, 170, 110, 0.35)');
  halo.addColorStop(1, 'rgba(255, 170, 110, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 170, sunY - 170, 340, 340);
  ctx.fillStyle = '#ffedbe';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 46, 0, Math.PI * 2);
  ctx.fill();

  // --- Skylines: mauve towers, a few warm windows still lit ----------------
  drawSkyline(ctx, GROUND_Y, '#4a2a55', 0.3, 311, 7, 9, 16);
  drawSkyline(ctx, GROUND_Y, '#2e1a3d', 0.4, 377, 8, 10, 18);

  // --- Wet rooftop floor ----------------------------------------------------
  const floor = ctx.createLinearGradient(0, GROUND_Y, 0, VIEW_H);
  floor.addColorStop(0, '#3d3350');
  floor.addColorStop(0.25, '#2e2742');
  floor.addColorStop(1, '#1c1626');
  ctx.fillStyle = floor;
  ctx.fillRect(0, GROUND_Y, VIEW_W, VIEW_H - GROUND_Y);
  // Tile seams, softer under the rain.
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= VIEW_W; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y);
    ctx.lineTo(x - 24, VIEW_H);
    ctx.stroke();
  }
  for (let y = GROUND_Y + 26; y < VIEW_H; y += 30) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(VIEW_W, y);
    ctx.stroke();
  }
  // Puddle glints: pale ellipses catching the dawn light.
  ctx.fillStyle = 'rgba(255, 214, 150, 0.14)';
  for (let i = 0; i < 6; i++) {
    const px = 120 + hash(i + 400) * 1040;
    const py = GROUND_Y + 34 + hash(i + 500) * 96;
    ctx.beginPath();
    ctx.ellipse(px, py, 56 + hash(i + 600) * 60, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Neon edge along the roof lip, warm gold at dawn, gently pulsing.
  const pulse = 0.65 + 0.35 * Math.sin(frame * 0.05);
  ctx.save();
  ctx.shadowColor = '#ffb347';
  ctx.shadowBlur = 18 * pulse;
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y + 1);
  ctx.lineTo(VIEW_W, GROUND_Y + 1);
  ctx.stroke();
  ctx.restore();

  // --- Neon sign: ROOFTOP RUMBLE, gold + rose at dawn ----------------------
  ctx.save();
  ctx.textAlign = 'left';
  ctx.shadowColor = '#ffb347';
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#ffedbe';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText('ROOFTOP', 96, 170);
  ctx.shadowColor = '#ff5e78';
  ctx.fillStyle = '#ffd7ec';
  ctx.fillText('RUMBLE', 96, 204);
  ctx.restore();

  // --- String lights across the top (dimmer in the morning light) -----------
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = 'rgba(30, 20, 40, 0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(60, 96);
  ctx.quadraticCurveTo(640, 170, 1220, 96);
  ctx.stroke();
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const x = 60 + (1220 - 60) * t;
    const y = 96 + Math.sin(t * Math.PI) * 44 + 8;
    const warm = hash(i + 3) > 0.4;
    ctx.shadowColor = warm ? '#ffd166' : '#9be7ff';
    ctx.shadowBlur = 10;
    ctx.fillStyle = warm ? '#ffd166' : '#9be7ff';
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // --- Paper lanterns --------------------------------------------------------
  drawLantern(ctx, 150, 300, '#ff6b5e', frame);
  drawLantern(ctx, 1120, 290, '#ffb347', frame + 20);

  // --- AC box + vent (set dressing on the right) -----------------------------
  ctx.fillStyle = '#4a405e';
  ctx.fillRect(1150, GROUND_Y - 64, 92, 64);
  ctx.fillStyle = '#382f4c';
  ctx.fillRect(1150, GROUND_Y - 64, 92, 10);
  ctx.strokeStyle = '#241d33';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(1158, GROUND_Y - 50 + i * 12);
    ctx.lineTo(1234, GROUND_Y - 50 + i * 12);
    ctx.stroke();
  }
  // Vent pipe on the left.
  ctx.fillStyle = '#3d3350';
  ctx.fillRect(36, GROUND_Y - 46, 54, 46);
  ctx.fillStyle = '#2e2742';
  ctx.fillRect(36, GROUND_Y - 46, 54, 8);

  // --- Rain: diagonal streaks falling across the whole scene -----------------
  // Positions are hash-based and scrolled by the frame counter, so the rain
  // moves without ever flickering or repeating visibly.
  ctx.save();
  ctx.strokeStyle = 'rgba(188, 216, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const rx = (((hash(i + 100) * VIEW_W - frame * 2) % VIEW_W) + VIEW_W) % VIEW_W;
    const ry = (hash(i + 200) * VIEW_H + frame * 14) % VIEW_H;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 5, ry + 16);
    ctx.stroke();
  }
  // Rain ripples where drops hit the wet floor.
  ctx.strokeStyle = 'rgba(188, 216, 255, 0.22)';
  for (let i = 0; i < 10; i++) {
    const px = (hash(i + 700) * VIEW_W + frame * 3) % VIEW_W;
    const py = GROUND_Y + 20 + hash(i + 800) * 120;
    const r = 4 + ((frame * 0.5 + i * 7) % 10);
    ctx.beginPath();
    ctx.ellipse(px, py, r, r * 0.35, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawLantern(ctx, x, y, color, frame) {
  const sway = Math.sin(frame * 0.03 + x) * 3;
  ctx.save();
  ctx.translate(x + sway, y);
  ctx.strokeStyle = '#1c1428';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -64);
  ctx.lineTo(0, -26);
  ctx.stroke();
  ctx.shadowColor = color;
  ctx.shadowBlur = 24;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, 0, 17, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.beginPath();
  ctx.ellipse(-5, -8, 5, 10, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-8, 24, 16, 5);
  ctx.restore();
}
