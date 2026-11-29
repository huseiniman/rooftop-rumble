// Rooftop Rumble — entry point: fixed-step loop at 60 steps/s and the
// staged screenshot mode (?shot=title|select|fight|special|ko|movelist|
// training), which freezes one scene for the screenshot tool.

import { Game } from './game.js';

const canvas = document.getElementById('game');
const game = new Game(canvas);
window.__game = game;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) game.setupShot(shot);

// Fixed-step loop: accumulate real time, run whole 1/60 s steps.
// At most 5 steps per animation frame, so a slow frame cannot spiral.
let last = performance.now();
let acc = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(100, now - last);
  last = now;
  acc += dt;
  let steps = 0;
  while (acc >= 1000 / 60 && steps < 5) {
    if (!game.frozen) game.update();
    acc -= 1000 / 60;
    steps++;
  }
  if (steps === 5) acc = 0;
  game.render();
}
requestAnimationFrame(loop);
