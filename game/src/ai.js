// Rooftop Rumble — adaptive CPU. It watches the opponent's public state
// (never their inputs), builds a habit profile — spammer, blocker, jumper
// or balanced — shifts its poke weights and aggression from the round
// score, and rethinks its plan every 7-16 frames. The direction toward
// the foe is recomputed every frame: a stale direction once marched the
// CPU into the wall, so it is never cached across frames.

export class AiController {
  constructor(me, foe) {
    this.me = me;
    this.foe = foe;
    this.plan = { move: 'none', attack: null, block: false, jump: false, until: 0, fired: true };
    this.adapt = this._freshAdapt();
    this._decayCounter = 0;
    this._lastFoeAttack = null;
  }

  _freshAdapt() {
    return { samples: 0, blocks: 0, jumps: 0, specials: 0, lights: 0, profile: 'balanced', aggression: 0 };
  }

  resetAdapt() {
    this.adapt = this._freshAdapt();
    this._decayCounter = 0;
    this._lastFoeAttack = null;
    this.plan.until = 0;
  }

  // Restore habit memory saved across a round boundary.
  adoptAdapt(saved) {
    this.adapt = { ...this._freshAdapt(), ...(saved ?? {}) };
  }

  // Sample the foe's public state once per frame.
  _noteFoe() {
    const a = this.adapt;
    const foe = this.foe;
    a.samples++;
    if (foe.state === 'block') a.blocks++;
    if (foe.state === 'jump') a.jumps++;
    if (foe.attack && foe.attack.frame === 0 && foe.attack.name !== this._lastFoeAttack) {
      if (foe.attack.name === 'special') a.specials++;
      if (foe.attack.name === 'light') a.lights++;
    }
    if (foe.attack) this._lastFoeAttack = foe.attack.name;
    else this._lastFoeAttack = null;
    // Counters decay every 300 frames so old habits fade.
    this._decayCounter++;
    if (this._decayCounter >= 300) {
      this._decayCounter = 0;
      a.samples = Math.floor(a.samples / 2);
      a.blocks = Math.floor(a.blocks / 2);
      a.jumps = Math.floor(a.jumps / 2);
      a.specials = Math.floor(a.specials / 2);
      a.lights = Math.floor(a.lights / 2);
    }
  }

  // Label the foe's habits from the counters. Priority: spammer, then
  // blocker, then jumper; needs at least 120 samples to call it.
  recomputeProfile() {
    const a = this.adapt;
    if (a.samples < 120) {
      a.profile = 'balanced';
      return a.profile;
    }
    const seconds = a.samples / 60;
    const specialRate = (a.specials / seconds) * 10;
    const jumpRate = (a.jumps / seconds) * 10;
    const blockFrac = a.blocks / a.samples;
    if (specialRate > 3) a.profile = 'spammer';
    else if (blockFrac > 0.4) a.profile = 'blocker';
    else if (jumpRate > 4) a.profile = 'jumper';
    else a.profile = 'balanced';
    return a.profile;
  }

  // Poke weights per profile. Blockers eat sweeps; jumpers eat anti-air
  // heavies; the base table favors jabs.
  _pokeWeights() {
    const p = this.adapt.profile;
    if (p === 'blocker') return { light: 0.2, heavy: 0.3, kick: 0.55 };
    if (p === 'jumper') return { light: 0.3, heavy: 0.5, kick: 0.25 };
    if (p === 'spammer') return { light: 0.5, heavy: 0.35, kick: 0.3 };
    const slow = this.me.id === 'terra' || this.me.id === 'volt';
    return slow
      ? { light: 0.5, heavy: 0.45, kick: 0.3 }
      : { light: 0.55, heavy: 0.35, kick: 0.25 };
  }

  _specialChance() {
    const p = this.adapt.profile;
    if (p === 'spammer') return 0.6;
    if (p === 'blocker') return 0.15;
    return this.me.id === 'nova' ? 0.35 : 0.25;
  }

  _pickWeighted(weights) {
    const total = weights.light + weights.heavy + weights.kick;
    let r = Math.random() * total;
    if ((r -= weights.light) < 0) return 'light';
    if ((r -= weights.heavy) < 0) return 'heavy';
    return 'kick';
  }

  // Decide a fresh plan for the next few frames.
  _rethink(frame) {
    const me = this.me;
    const foe = this.foe;
    const dist = Math.abs(foe.x - me.x);
    const plan = { move: 'none', attack: null, block: false, jump: false, fired: false };
    // Anti-air: the foe is jumping in close — meet them with a heavy.
    if (foe.state === 'jump' && dist < 150) {
      plan.attack = 'heavy';
      plan.move = 'none';
    } else if (dist > 115) {
      // Out of poke range (the longest poke reaches ~115 px past the
      // body box): walk in first, or fire a projectile from afar.
      plan.move = 'toward';
      // Jump in sometimes; slow fighters rarely do.
      const jumpP = me.id === 'terra' || me.id === 'volt' ? 0.06 : 0.16;
      if (Math.random() < jumpP) plan.jump = true;
      if (me.meter >= 50 && Math.random() < this._specialChance()) {
        plan.attack = 'special';
        plan.move = 'none';
      }
    } else {
      // In range: poke by profile weights, sometimes hold guard.
      if (foe.state === 'attack' && Math.random() < 0.35) {
        plan.block = true;
      } else if (Math.random() < 0.1) {
        plan.block = true;
      } else {
        plan.attack = this._pickWeighted(this._pokeWeights());
        // Chain a light after a hit: the CPU only chains when the
        // previous blow actually connected (hit or blockstun).
        if (plan.attack === 'light' && foe.state !== 'hit' && foe.state !== 'blockstun' && Math.random() < 0.5) {
          plan.attack = 'heavy';
        }
      }
    }
    // Rethink faster when aggressive, slower when behind on nerve.
    const interval = Math.max(7, Math.min(16, Math.round(16 - this.adapt.aggression * 8)));
    plan.until = frame + interval;
    this.plan = plan;
    return plan;
  }

  // One input object per frame, shaped like Input.readInputs returns.
  update(frame) {
    this._noteFoe();
    this.recomputeProfile();
    // Aggression follows the round score: behind -> press harder.
    this.adapt.aggression = Math.max(-0.5, Math.min(0.5, (this.foe.roundsWon - this.me.roundsWon) * 0.5));
    if (frame >= this.plan.until) this._rethink(frame);
    const plan = this.plan;
    const me = this.me;
    const foe = this.foe;
    const toward = foe.x > me.x ? 1 : -1;
    const input = {
      left: false, right: false, toward: false,
      jump: false, crouch: false,
      light: false, heavy: false, kick: false, special: false,
      block: !!plan.block,
    };
    if (plan.move === 'toward') {
      if (toward === 1) input.right = true;
      else input.left = true;
      input.toward = true;
    }
    if (plan.jump && me.onGround) {
      input.jump = true;
      plan.jump = false;
    }
    // Fire a planned attack once, on the first frame of the plan.
    if (plan.attack && !plan.fired && me.state !== 'attack') {
      input[plan.attack] = true;
      plan.fired = true;
    }
    return input;
  }
}
