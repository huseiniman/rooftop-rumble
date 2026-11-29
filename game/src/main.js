// main.js — boot + fixed-step loop.
// ?shot=title|select|fight|special|ko stages one frozen scene for the
// entry screenshots instead of running the loop. window.__game is exposed
// so the play test can drive and inspect the game.

import { AudioEngine } from './audio.js';
import { Game } from './game.js';
import { Input } from './input.js';

const canvas = document.getElementById('game');
const input = new Input();
const audio = new AudioEngine();
const game = new Game(canvas, input, audio);
window.__game = game;

// Audio may only start after a user gesture: unlock it on the first key.
let audioUnlocked = false;
window.addEventListener('keydown', () => {
  if (audioUnlocked) return;
  audioUnlocked = true;
  audio.ensure();
  audio.startMusic();
});

const shot = new URLSearchParams(window.location.search).get('shot');
if (shot) {
  // Frozen staged scene: render exactly once.
  game._shotFrozen = true;
  game.setupShot(shot);
  game.render();
} else {
  // Fixed 60 Hz simulation, decoupled from the display refresh rate.
  const STEP_MS = 1000 / 60;
  let last = performance.now();
  let acc = 0;
  const frame = (now) => {
    const dt = Math.min(100, now - last);
    last = now;
    acc += dt;
    let steps = 0;
    while (acc >= STEP_MS && steps < 5) {
      game.update();
      input.endStep();
      acc -= STEP_MS;
      steps++;
    }
    if (steps === 5) acc = 0;
    game.render();
    audio.update();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
