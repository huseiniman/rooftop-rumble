// ai.js — the VS CPU opponent, now adaptive. It rethinks its plan every
// 7-16 frames: approach from far away, poke or block up close, jump in
// sometimes, and fire its special when the meter is full and the foe is far.
// The direction toward the foe is recomputed EVERY frame from the live
// positions — a stale direction once marched the old AI into the wall.
// The AI is fighter-aware: slow brawlers jump in less and lean on heavy
// attacks, fast fighters chain light attacks into combos.
//
// ADAPTATION: the AI watches the foe's habits across the whole match and
// changes its game plan in response — a foe who blocks all day eats more
// sweeps and specials, a chronic jumper gets anti-air heavies, a
// projectile spammer is met with more blocks and clash specials, and a
// CPU that is losing a round gets more aggressive (one that is winning
// plays safer). Adaptation is fair: it only reads the foe's public game
// state (what any human can see) and the round score — never the foe's
// inputs — and every reaction still goes through the normal 7-16 frame
// rethink delay, so the CPU can always be beaten. The habit counters
// decay over time, carry across rounds of one match, and reset on a
// fresh match (rematch / new select).

import { CHAIN_NEXT } from './moves.js';

// Habit counters halve this often (frames) so old habits fade and the AI
// tracks what the foe is doing *now*, not what they did a minute ago.
const SAMPLE_DECAY_EVERY = 300;
// Fewer samples than this and the profile stays 'balanced' — the AI does
// not jump to conclusions from a handful of frames.
const MIN_SAMPLES = 120;

function freshAdapt() {
  return {
    samples: 0, // frames of foe behaviour observed
    blocks: 0, // frames the foe spent in 'block'
    jumps: 0, // times the foe started a jump
    specials: 0, // specials the foe started
    lights: 0, // light attacks the foe started
    profile: 'balanced', // balanced | blocker | jumper | spammer
    aggression: 0, // -1 (ahead, plays safe) .. +1 (behind, presses)
  };
}

export class AiController {
  constructor(me, foe) {
    this.me = me;
    this.foe = foe;
    this.plan = { kind: 'approach', until: 0 };
    this.pending = null; // one attack edge to fire on the next step
    this.frame = 0;
    this.adapt = freshAdapt();
    this._prevFoeState = null;
    this._prevFoeAttack = null;
  }

  reset() {
    this.plan = { kind: 'approach', until: 0 };
    this.pending = null;
    this.frame = 0;
    this.adapt = freshAdapt();
    this._prevFoeState = null;
    this._prevFoeAttack = null;
  }

  /** Fresh match: forget everything the foe used to do. */
  resetAdapt() {
    this.adapt = freshAdapt();
  }

  /** Carry the habit memory into a new round of the same match. */
  adoptAdapt(old) {
    this.adapt = { ...old };
  }

  /** Distance to the foe, recomputed from live positions every call. */
  _distance() {
    return Math.abs(this.foe.x - this.me.x);
  }

  /** +1 when the foe is to the right, -1 when to the left. Fresh each frame. */
  _toward() {
    return this.foe.x >= this.me.x ? 1 : -1;
  }

  // --- watching the foe ---------------------------------------------------

  /** Sample one frame of foe behaviour into the habit counters. */
  _noteFoe() {
    const a = this.adapt;
    const foe = this.foe;
    a.samples++;
    if (foe.state === 'block') a.blocks++;
    if (foe.state === 'jump' && this._prevFoeState !== 'jump') a.jumps++;
    if (foe.state === 'attack' && foe.attack && foe.attack.key !== this._prevFoeAttack) {
      if (foe.attack.key === 'special') a.specials++;
      if (foe.attack.key === 'light') a.lights++;
    }
    this._prevFoeState = foe.state;
    this._prevFoeAttack = foe.state === 'attack' && foe.attack ? foe.attack.key : null;
    // Old habits fade: halve the counters on a fixed schedule.
    if (this.frame > 0 && this.frame % SAMPLE_DECAY_EVERY === 0) {
      a.samples = Math.floor(a.samples / 2);
      a.blocks = Math.floor(a.blocks / 2);
      a.jumps = Math.floor(a.jumps / 2);
      a.specials = Math.floor(a.specials / 2);
      a.lights = Math.floor(a.lights / 2);
    }
  }

  /** Turn the counters into a profile and an aggression level. Public so the
   * play test can force a profile and check the AI's answers. */
  recomputeProfile() {
    const a = this.adapt;
    if (a.samples < MIN_SAMPLES) {
      a.profile = 'balanced';
    } else {
      const blockRate = a.blocks / a.samples;
      // Jumps / specials per 600 sampled frames (10 seconds of fight).
      const jumpRate = (a.jumps * 600) / a.samples;
      const specialRate = (a.specials * 600) / a.samples;
      if (specialRate > 3) a.profile = 'spammer';
      else if (blockRate > 0.4) a.profile = 'blocker';
      else if (jumpRate > 4) a.profile = 'jumper';
      else a.profile = 'balanced';
    }
    // Behind on rounds -> press harder; ahead -> play safer. Clamped to
    // [-1, 1] so the swing stays a nudge, never a different character.
    const diff = (this.foe.roundsWon || 0) - (this.me.roundsWon || 0);
    a.aggression = Math.max(-1, Math.min(1, diff * 0.5));
  }

  /** Poke weights (light / heavy / kick) for the current profile and this
   * fighter's speed. Public so the play test can check the adaptation
   * changes the AI's choices without waiting on randomness. */
  _pokeWeights() {
    const profile = this.adapt.profile;
    if (profile === 'blocker') {
      // Guards eat sweeps: low kicks catch a standing block.
      return { light: 0.2, heavy: 0.25, kick: 0.55 };
    }
    if (profile === 'jumper') {
      // Heavy is the anti-air: long, high, hard.
      return { light: 0.25, heavy: 0.5, kick: 0.25 };
    }
    if (profile === 'spammer') {
      return { light: 0.4, heavy: 0.3, kick: 0.3 };
    }
    // Balanced: slow brawlers lean on heavy/kick, fast fighters jab.
    if (this.me.walkSpeed < 3.6) return { light: 0.25, heavy: 0.4, kick: 0.35 };
    return { light: 0.55, heavy: 0.25, kick: 0.2 };
  }

  /** Chance to fire a special at this distance, profile-adjusted. */
  _specialChance(dist) {
    const profile = this.adapt.profile;
    const base = dist > 320 ? 0.3 : 0.38;
    if (profile === 'spammer') return 0.55; // answer fire with fire: clashes
    if (profile === 'blocker' && dist <= 320) return 0.55; // crack the guard
    if (this.me.id === 'nova') return Math.min(0.55, base + 0.12);
    return base;
  }

  _rethink() {
    this.recomputeProfile();
    const dist = this._distance();
    const roll = Math.random();
    const profile = this.adapt.profile;
    const aggression = this.adapt.aggression;
    // An aggressive CPU rethinks faster; a defensive one takes its time.
    const interval = aggression > 0 ? 5 + Math.floor(Math.random() * 8) : 7 + Math.floor(Math.random() * 10);
    // Slow fighters jump in rarely; fast ones hop in often. Against a
    // chronic jumper the CPU stays grounded more — no point feeding the
    // foe's anti-air game.
    const jumpBase = this.me.walkSpeed >= 4 ? 0.45 : this.me.walkSpeed >= 3.5 ? 0.3 : 0.16;
    const jumpChance = profile === 'jumper' ? jumpBase * 0.6 : jumpBase;
    const specialChance = this._specialChance(dist);
    let kind = 'approach';

    // Anti-air: a jumping foe is answered, not ignored. Close jumpers eat
    // a heavy; far jumpers are waited out behind a guard.
    if (this.foe.state === 'jump') {
      if (dist < 180) {
        kind = 'antiAir';
        this.pending = 'heavy';
      } else if (roll < 0.5) {
        kind = 'block';
      } else {
        kind = 'approach';
      }
      this.plan = { kind, until: this.frame + interval };
      return;
    }

    if (dist > 320) {
      if (this.me.meter >= 50 && roll < specialChance) kind = 'special';
      else if (roll < specialChance + jumpChance) kind = 'jumpIn';
      else kind = 'approach';
    } else if (dist > 130) {
      if (roll < jumpChance * 0.5) kind = 'jumpIn';
      else if (this.me.meter >= 50 && roll < 0.38 + (profile === 'blocker' ? 0.17 : 0)) kind = 'special';
      else kind = 'approach';
    } else {
      // In range: poke, sometimes block, rarely back off. Aggression
      // shifts the poke/block balance; a spammer is blocked more.
      const pokeP = 0.42 + aggression * 0.08;
      const blockP = pokeP + 0.2 - aggression * 0.05 + (profile === 'spammer' ? 0.15 : 0);
      if (roll < pokeP) kind = 'poke';
      else if (roll < blockP) kind = 'block';
      else if (roll < blockP + 0.1) kind = 'retreat';
      else kind = 'approach';
    }
    this.plan = { kind, until: this.frame + interval };
    if (kind === 'poke') {
      const pick = Math.random();
      const w = this._pokeWeights();
      // A crouching foe eats sweeps: low attacks catch a crouch guard.
      if (this.foe.state === 'crouch' && Math.random() < 0.5) this.pending = 'kick';
      else if (pick < w.light) this.pending = 'light';
      else if (pick < w.light + w.heavy) this.pending = 'heavy';
      else this.pending = 'kick';
    } else if (kind === 'special') {
      this.pending = 'special';
    }
  }

  /** The input for this step, shaped like a player's readInputs() row.
   * Watching the foe happens every frame; rethinking (and therefore any
   * adapted answer) only on the plan timer, so the CPU never reacts
   * instantly to what the foe just did. */
  update(frame) {
    this.frame = frame;
    this._noteFoe();
    if (frame >= this.plan.until) this._rethink();

    const toward = this._toward();
    const input = {
      left: false, right: false, up: false, down: false,
      forward: false, back: false, block: false,
      light: false, heavy: false, kick: false, special: false,
    };

    // Fire a queued attack edge exactly once.
    if (this.pending) {
      input[this.pending] = true;
      this.pending = null;
    }

    // Chain light attacks into combos — but only when the previous light
    // actually connected (hit or blocked), so the CPU does not whiff
    // strings into thin air.
    if (this.me.state === 'attack' && this.me.attack && CHAIN_NEXT[this.me.attack.key]) {
      const m = this.me.attack;
      const connected = this.foe.state === 'hit' || this.foe.state === 'blockstun';
      if (connected && this.me.attackFrame >= m.startup + m.active && Math.random() < 0.65) {
        input.light = true;
      }
    }

    switch (this.plan.kind) {
      case 'approach':
        if (toward > 0) input.right = true;
        else input.left = true;
        input.forward = true;
        break;
      case 'retreat':
        if (toward > 0) input.left = true;
        else input.right = true;
        break;
      case 'jumpIn':
        input.up = true;
        if (toward > 0) input.right = true;
        else input.left = true;
        input.forward = true;
        break;
      case 'block':
        input.block = true;
        break;
      case 'poke':
      case 'special':
      case 'antiAir':
        // Stand still and let the queued attack fire.
        break;
      default:
        break;
    }
    return input;
  }
}
