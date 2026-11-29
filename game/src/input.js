// Rooftop Rumble — keyboard + gamepad input with edge detection.
// Pad 0 drives player 1, pad 1 drives player 2; keyboard always works
// as a fallback. Blocking is holding away from the opponent.

import { GAMEPAD_DEADZONE } from './config.js';

// P1 keys / P2 keys.
const P1 = {
  left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS',
  light: 'KeyF', heavy: 'KeyG', kick: 'KeyH', special: 'KeyJ',
};
const P2 = {
  left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown',
  light: 'Comma', heavy: 'Period', kick: 'Slash', special: 'ShiftRight',
};

// Gamepad buttons: 0 light, 1 heavy, 2 kick, 3 special, 4-7 block,
// 8 stage cycle (Back), 9 confirm (Start). Axes 0 = stick X, 14/15 = d-pad.
const PAD = { light: 0, heavy: 1, kick: 2, special: 3, block: [4, 5, 6, 7], stage: 8, confirm: 9 };

export class Input {
  constructor() {
    this.keys = new Set();
    this.edges = new Set();
    this.padPrev = [new Array(17).fill(false), new Array(17).fill(false)];
    this.padStageEdge = [false, false];
    this.padConfirmEdge = [false, false];
    window.addEventListener('keydown', (e) => {
      if (!this.keys.has(e.code)) this.edges.add(e.code);
      this.keys.add(e.code);
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  isDown(code) {
    return this.keys.has(code);
  }

  justPressed(code) {
    return this.edges.has(code);
  }

  // Call once per game step so edges fire exactly once.
  endFrame() {
    this.edges.clear();
    this.padStageEdge = [false, false];
    this.padConfirmEdge = [false, false];
  }

  // --- gamepads -----------------------------------------------------------
  _pads() {
    try {
      if (typeof navigator === 'undefined' || !navigator.getGamepads) return [null, null];
      const pads = navigator.getGamepads();
      return [pads?.[0] ?? null, pads?.[1] ?? null];
    } catch {
      return [null, null];
    }
  }

  _padButton(pad, i) {
    return !!(pad && pad.buttons && pad.buttons[i] && pad.buttons[i].pressed);
  }

  _padAxis(pad) {
    if (!pad || !pad.axes) return 0;
    const v = pad.axes[0] ?? 0;
    return Math.abs(v) > GAMEPAD_DEADZONE ? v : 0;
  }

  // Edge of a pad button: true only on the frame it goes down.
  // readInputs calls this once per step for the fight buttons, and
  // pollPadMenu once per step for the menu buttons, so no edge is
  // ever consumed twice in the same frame.
  _padEdge(idx, i) {
    const pads = this._pads();
    const now = this._padButton(pads[idx], i);
    const was = this.padPrev[idx][i];
    this.padPrev[idx][i] = now;
    return now && !was;
  }

  // Poll pad edges that the menu consumes (stage cycle / confirm).
  pollPadMenu() {
    for (let i = 0; i < 2; i++) {
      if (this._padEdge(i, PAD.stage)) this.padStageEdge[i] = true;
      if (this._padEdge(i, PAD.confirm)) this.padConfirmEdge[i] = true;
    }
  }

  padStagePressed(idx) {
    return this.padStageEdge[idx];
  }

  padConfirmPressed(idx) {
    return this.padConfirmEdge[idx];
  }

  // Per-player fight input, keyboard + pad merged. Attack fields are
  // edges (one tap = one attempt); movement fields are held states.
  // `facing` is 1 when the fighter looks right, -1 when left.
  readInputs(facing1, facing2) {
    const pads = this._pads();
    const build = (keys, padIdx, facing) => {
      const pad = pads[padIdx];
      const axis = this._padAxis(pad);
      const dpadLeft = this._padButton(pad, 14);
      const dpadRight = this._padButton(pad, 15);
      const stickLeft = axis < 0;
      const stickRight = axis > 0;
      const left = this.isDown(keys.left) || dpadLeft || stickLeft;
      const right = this.isDown(keys.right) || dpadRight || stickRight;
      // Holding away from the foe blocks.
      const away = facing === 1 ? left : right;
      const toward = facing === 1 ? right : left;
      const blockHeld = away || PAD.block.some((b) => this._padButton(pad, b));
      return {
        left, right, toward,
        jump: this.justPressed(keys.up) || this._padEdge(padIdx, 12),
        crouch: this.isDown(keys.down) || this._padButton(pad, 13),
        light: this.justPressed(keys.light) || this._padEdge(padIdx, PAD.light),
        heavy: this.justPressed(keys.heavy) || this._padEdge(padIdx, PAD.heavy),
        kick: this.justPressed(keys.kick) || this._padEdge(padIdx, PAD.kick),
        special: this.justPressed(keys.special) || this._padEdge(padIdx, PAD.special),
        block: blockHeld,
      };
    };
    return { p1: build(P1, 0, facing1), p2: build(P2, 1, facing2) };
  }
}
