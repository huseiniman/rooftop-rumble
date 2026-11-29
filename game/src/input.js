// input.js — keyboard state with per-step edge detection, plus standard
// Gamepad API support (pad 0 = player 1, pad 1 = player 2; keyboard stays
// as fallback and always works alongside a pad).
// Held keys are read every step; a key pressed between steps is remembered
// in `justPressed` until the game consumes it at the end of the step, so
// quick taps are never lost even when several steps run in one frame.
//
import { PAD_AXIS_DEADZONE, PAD_AXIS_VERTICAL } from './config.js';

// Gamepad mapping (standard mapping): left stick / d-pad moves, X/A (0)
// light, B/O (1) heavy, X/□ (2) kick, Y/△ (3) special, LB/RB/LT/RT
// (4-7) block, Start (9) or A (0) confirms in menus.

const P1_KEYS = {
  left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS',
  light: 'KeyF', heavy: 'KeyG', kick: 'KeyH', special: 'KeyJ',
};

const P2_KEYS = {
  left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown',
  light: 'Comma', heavy: 'Period', kick: 'Slash', special: 'ShiftRight',
};

// Standard-mapping button indices.
const PAD = {
  light: 0, heavy: 1, kick: 2, special: 3,
  block: [4, 5, 6, 7],
  dpadUp: 12, dpadDown: 13, dpadLeft: 14, dpadRight: 15,
  start: 9,
  back: 8, // Back / Select: cycles the stage on the select screen.
};

export class Input {
  constructor() {
    this.held = new Set();
    this.justPressed = new Set();
    // Per-pad state: held button indices, edges this step, stick axes.
    this._padHeld = [new Set(), new Set()];
    this._padEdge = [new Set(), new Set()];
    this._padAxes = [[0, 0], [0, 0]];
    this._padSeen = [false, false];
    this._onKeyDown = (e) => {
      // Let the browser keep its own shortcuts alone; game keys never scroll.
      if (this._isGameKey(e.code)) e.preventDefault();
      if (!e.repeat) {
        this.held.add(e.code);
        this.justPressed.add(e.code);
      }
    };
    this._onKeyUp = (e) => {
      this.held.delete(e.code);
    };
    this._onBlur = () => {
      this.held.clear();
    };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
  }

  _isGameKey(code) {
    return (
      code.startsWith('Key') || code.startsWith('Arrow') || code.startsWith('Digit') ||
      ['Comma', 'Period', 'Slash', 'ShiftRight', 'ShiftLeft', 'Escape', 'Space', 'Enter'].includes(code)
    );
  }

  isHeld(code) {
    return this.held.has(code);
  }

  /** True only on the step right after the key went down. */
  wasPressed(code) {
    return this.justPressed.has(code);
  }

  /** True when any game key went down since the last step. */
  anyPressed() {
    return this.justPressed.size > 0;
  }

  /** Call once after each simulation step so edges fire exactly once. */
  endStep() {
    this.justPressed.clear();
    this._padEdge[0].clear();
    this._padEdge[1].clear();
  }

  // --- gamepads -----------------------------------------------------------

  /** Poll both pads; safe when no pad is connected or the API is absent. */
  _pollGamepads() {
    try {
      if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
      const pads = navigator.getGamepads();
      for (let i = 0; i < 2; i++) {
        const pad = pads && pads[i];
        if (!pad || !pad.connected) {
          this._padHeld[i].clear();
          this._padAxes[i] = [0, 0];
          this._padSeen[i] = false;
          continue;
        }
        this._padSeen[i] = true;
        const prev = this._padHeld[i];
        const now = new Set();
        const buttons = pad.buttons || [];
        for (let b = 0; b < buttons.length; b++) {
          if (buttons[b] && buttons[b].pressed) now.add(b);
        }
        for (const b of now) {
          if (!prev.has(b)) this._padEdge[i].add(b);
        }
        this._padHeld[i] = now;
        const axes = pad.axes || [];
        this._padAxes[i] = [axes[0] || 0, axes[1] || 0];
      }
    } catch { /* a pad hiccup must never break the game */ }
  }

  /** True while pad `i` holds button `b`. */
  _padHeldButton(i, b) {
    return this._padHeld[i].has(b);
  }

  /** True on the step right after pad `i` pressed button `b`. */
  _padPressedButton(i, b) {
    return this._padEdge[i].has(b);
  }

  /** -1/0/+1 menu direction from pad `i`'s d-pad, edge-triggered. */
  padMenuDir(i) {
    this._pollGamepads();
    if (this._padPressedButton(i, PAD.dpadLeft)) return -1;
    if (this._padPressedButton(i, PAD.dpadRight)) return 1;
    return 0;
  }

  /** Confirm in menus: A (0) or Start (9) on pad `i`, edge-triggered. */
  padConfirm(i) {
    this._pollGamepads();
    return this._padPressedButton(i, PAD.light) || this._padPressedButton(i, PAD.start);
  }

  /** Cycle the stage on the select screen: Back / Select (8) on pad `i`,
   * edge-triggered, so one press changes the stage exactly once. */
  padStageCycle(i) {
    this._pollGamepads();
    return this._padPressedButton(i, PAD.back);
  }

  /** True when pad `i` is connected (seen during the last poll). */
  padConnected(i) {
    return this._padSeen[i];
  }

  /**
   * Read both players' controls for this step.
   * `facing1`/`facing2` are +1 (looking right) or -1 (looking left): holding
   * the key away from the opponent is a block, never a retreat.
   * Keyboard and gamepad merge: either device can drive a player.
   */
  readInputs(facing1, facing2) {
    this._pollGamepads();
    const read = (keys, padIndex, facing) => {
      const back = facing === 1 ? keys.left : keys.right;
      const fwd = facing === 1 ? keys.right : keys.left;
      const held = this._padHeld[padIndex];
      const edge = this._padEdge[padIndex];
      const axes = this._padAxes[padIndex];
      const padLeft = held.has(PAD.dpadLeft) || axes[0] < -PAD_AXIS_DEADZONE;
      const padRight = held.has(PAD.dpadRight) || axes[0] > PAD_AXIS_DEADZONE;
      const padUp = held.has(PAD.dpadUp) || axes[1] < -PAD_AXIS_VERTICAL;
      const padDown = held.has(PAD.dpadDown) || axes[1] > PAD_AXIS_VERTICAL;
      const padBlock = PAD.block.some((b) => held.has(b));
      return {
        left: this.isHeld(keys.left) || padLeft,
        right: this.isHeld(keys.right) || padRight,
        up: this.isHeld(keys.up) || padUp,
        down: this.isHeld(keys.down) || padDown,
        forward: this.isHeld(fwd) || (facing === 1 ? padRight : padLeft),
        back: this.isHeld(back) || (facing === 1 ? padLeft : padRight),
        block: this.isHeld(back) || padBlock,
        light: this.wasPressed(keys.light) || edge.has(PAD.light),
        heavy: this.wasPressed(keys.heavy) || edge.has(PAD.heavy),
        kick: this.wasPressed(keys.kick) || edge.has(PAD.kick),
        special: this.wasPressed(keys.special) || edge.has(PAD.special),
      };
    };
    return [read(P1_KEYS, 0, facing1), read(P2_KEYS, 1, facing2)];
  }

  /** Menu keys, shared by every screen. */
  menuPressed(code) {
    return this.wasPressed(code);
  }
}
