// fighter.js — the Fighter class: state machine, physics, hit resolution,
// combo chains, parry, and procedural drawing. One fighter, drawn from
// code: no sprites. States: idle, walk, jump, crouch, attack, block, hit,
// blockstun, stagger, down, ko, win. Facing is set by the Game each step;
// the fighter never turns mid-attack.
//
// Combo: pressing light during the recovery of light/light2 chains into
// the next move of the string (light -> light2 -> finisher).
// Parry: starting a block within PARRY_WINDOW_FRAMES before a melee hit
// lands turns the blow aside — the attacker staggers, the defender gains
// meter, and no damage is taken.

import {
  ALT_PALETTES, COMBO_WINDOW_FRAMES, FIGHTERS, GRAVITY, GROUND_Y,
  JUMP_VELOCITY, MAX_HP, MAX_METER, PARRY_METER_GAIN,
  PARRY_STAGGER_FRAMES, PARRY_WINDOW_FRAMES, SPECIAL_COST,
  STAGE_MAX_X, STAGE_MIN_X, WALK_DUST_EVERY_FRAMES,
} from './config.js';
import { CHAIN_NEXT, movesFor } from './moves.js';

const DOWN_FRAMES = 55;

export class Fighter {
  constructor(fighterId, side, alt = false) {
    this.id = fighterId;
    this.side = side; // 1 = left player, 2 = right player
    const def = FIGHTERS[fighterId];
    this.name = def.name;
    this.fullName = def.fullName;
    this.blurb = def.blurb;
    this.height = def.height;
    this.halfWidth = def.halfWidth;
    this.walkSpeed = def.walkSpeed;
    this.colors = alt ? { ...def, ...ALT_PALETTES[fighterId] } : { ...def };
    this.moves = movesFor(fighterId);
    this.roundsWon = 0;
    this.reset(STAGE_MIN_X + 200, 1);
  }

  reset(x, facing) {
    this.x = x;
    this.y = GROUND_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.hp = MAX_HP;
    this.hpShown = MAX_HP;
    this.meter = 0;
    this.state = 'idle';
    this.stateFrame = 0;
    this.attack = null;
    this.attackFrame = 0;
    this.attackHitDone = false;
    this.onGround = true;
    this.walkPhase = 0;
    this.blockFrame = 0;
    this.chainQueued = false;
  }

  get isNeutral() {
    return ['idle', 'walk', 'crouch', 'block'].includes(this.state);
  }

  get isDown() {
    return this.state === 'down' || this.state === 'ko';
  }

  // --- state machine ----------------------------------------------------

  startAttack(key) {
    if (!this.isNeutral) return false;
    const move = this.moves[key];
    if (!move) return false;
    if (key === 'special') {
      if (this.meter < SPECIAL_COST) return false;
      this.meter -= SPECIAL_COST;
    }
    this.attack = move;
    this.attackFrame = 0;
    this.attackHitDone = false;
    this.chainQueued = false;
    this.state = 'attack';
    this.stateFrame = 0;
    return true;
  }

  /** Chain from the current light attack into the next move of the string. */
  _chainAttack() {
    const nextKey = this.attack ? CHAIN_NEXT[this.attack.key] : null;
    if (!nextKey) return false;
    const move = this.moves[nextKey];
    if (!move) return false;
    this.attack = move;
    this.attackFrame = 0;
    this.attackHitDone = false;
    this.chainQueued = false;
    return true;
  }

  update(input, foe, game) {
    if (this.state === 'ko' || this.state === 'win') return;

    // Stun, stagger and knockdown count down, then back to neutral.
    if (this.state === 'hit' || this.state === 'blockstun' || this.state === 'stagger') {
      this.stateFrame--;
      if (this.stateFrame <= 0) this.state = 'idle';
      this._applyPushbackDecay();
      return;
    }
    if (this.state === 'down') {
      this.stateFrame--;
      if (this.stateFrame <= 0) this.state = 'idle';
      return;
    }

    // Attack timeline: the Game checks the attack box on active frames.
    if (this.state === 'attack') {
      this.attackFrame++;
      const move = this.attack;
      if (move && this.attackFrame === move.startup && move.projectile) {
        game.spawnProjectile(this);
      }
      if (move) {
        // Chain window: a light press during the active frames is buffered,
        // and one during recovery fires the next move of the string at once.
        if (input && input.light && CHAIN_NEXT[move.key]) {
          if (this.attackFrame >= move.startup) this.chainQueued = true;
        }
        if (this.chainQueued && this.attackFrame >= move.startup + move.active) {
          if (this._chainAttack()) {
            game.audio.whoosh();
            return;
          }
        }
      }
      if (move && this.attackFrame >= move.startup + move.active + move.recovery) {
        this.state = 'idle';
        this.attack = null;
      }
      return;
    }

    // Airborne: gravity until we land.
    if (!this.onGround || this.state === 'jump') {
      this.vy += GRAVITY;
      this.y += this.vy;
      if (this.y >= GROUND_Y) {
        this.y = GROUND_Y;
        this.vy = 0;
        this.onGround = true;
        this.state = 'idle';
        game.particles.spawnDust(this.x, GROUND_Y, 5);
      }
      // Air drift: keep the walk direction while jumping.
      if (input) {
        if (input.left) this.x -= this.walkSpeed * 0.7;
        if (input.right) this.x += this.walkSpeed * 0.7;
      }
      this.x = Math.max(STAGE_MIN_X, Math.min(STAGE_MAX_X, this.x));
      return;
    }

    if (!input) return;

    // Attacks come first: they cancel neutral states.
    if (input.light) {
      if (this.startAttack('light')) { game.audio.whoosh(); return; }
    }
    if (input.heavy) {
      if (this.startAttack('heavy')) { game.audio.whoosh(); return; }
    }
    if (input.kick) {
      if (this.startAttack('kick')) { game.audio.whoosh(); return; }
    }
    if (input.special) {
      if (this.startAttack('special')) { game.audio.special(); return; }
    }

    // Block: holding away from the foe plants your feet. blockFrame counts
    // how long the guard has been up — a fresh guard can parry.
    if (input.block) {
      if (this.state !== 'block') this.blockFrame = 0;
      this.state = 'block';
      this.blockFrame++;
      this.vx = 0;
      return;
    }
    this.blockFrame = 0;

    if (input.down) {
      this.state = 'crouch';
      this.vx = 0;
      return;
    }

    if (input.up) {
      this.vy = JUMP_VELOCITY;
      this.onGround = false;
      this.state = 'jump';
      game.audio.whoosh();
      return;
    }

    // Walk.
    let move = 0;
    if (input.left) move -= 1;
    if (input.right) move += 1;
    if (move !== 0) {
      this.state = 'walk';
      this.x += move * this.walkSpeed;
      this.walkPhase += 1;
      if (this.walkPhase % WALK_DUST_EVERY_FRAMES === 0) game.particles.spawnDust(this.x, GROUND_Y, 1);
    } else {
      this.state = 'idle';
    }
    this.x = Math.max(STAGE_MIN_X, Math.min(STAGE_MAX_X, this.x));
  }

  _applyPushbackDecay() {
    this.x = Math.max(STAGE_MIN_X, Math.min(STAGE_MAX_X, this.x));
  }

  // --- hit boxes ---------------------------------------------------------

  bodyBox() {
    if (this.isDown) {
      return { x0: this.x - this.halfWidth * 1.5, x1: this.x + this.halfWidth * 1.5, y0: this.y - 26, y1: this.y };
    }
    const h = this.state === 'crouch' ? this.height * 0.62 : this.height;
    return { x0: this.x - this.halfWidth, x1: this.x + this.halfWidth, y0: this.y - h, y1: this.y };
  }

  /** The attack's hit box while its active frames run, else null. */
  attackBox() {
    if (this.state !== 'attack' || !this.attack) return null;
    const m = this.attack;
    if (this.attackFrame < m.startup || this.attackFrame >= m.startup + m.active) return null;
    if (m.projectile) return null;
    const front = this.x + this.facing * this.halfWidth;
    const far = front + this.facing * m.range;
    const x0 = Math.min(front, far);
    const x1 = Math.max(front, far);
    if (m.key === 'kick' || m.key === 'finisher') return { x0, x1, y0: this.y - 42, y1: this.y - 2 };
    return { x0, x1, y0: this.y - this.height * 0.94, y1: this.y - 8 };
  }

  // --- taking a hit ------------------------------------------------------

  /**
   * Resolve an incoming attack. Returns 'hit', 'blocked', 'parried' or
   * 'ignored'. `attacker` is the fighter (or projectile owner) that dealt
   * the blow. `game` is the Game, used to stagger a parried attacker.
   */
  takeHit(move, attacker, game) {
    if (this.state === 'ko' || this.state === 'down') return 'ignored';
    const away = this.x >= attacker.x ? 1 : -1;

    // Parry: a fresh guard (started within the parry window) turns a melee
    // blow aside. No damage, the attacker staggers, the defender gains meter.
    if (this.state === 'block' && this.blockFrame <= PARRY_WINDOW_FRAMES && !move.projectile) {
      this.meter = Math.min(MAX_METER, this.meter + PARRY_METER_GAIN);
      if (attacker && attacker !== this && attacker.state === 'attack') {
        attacker.state = 'stagger';
        attacker.stateFrame = PARRY_STAGGER_FRAMES;
        attacker.attack = null;
        attacker.attackHitDone = true;
        attacker.chainQueued = false;
      }
      return 'parried';
    }

    // Blocking: chip damage only, plus blockstun and pushback.
    if (this.state === 'block' || this.state === 'blockstun') {
      this.hp = Math.max(0, this.hp - move.chip);
      this.state = 'blockstun';
      this.stateFrame = move.blockstun;
      this.attack = null;
      this.x = Math.max(STAGE_MIN_X, Math.min(STAGE_MAX_X, this.x + away * (4 + move.damage * 0.4)));
      this.meter = Math.min(MAX_METER, this.meter + Math.floor(move.meter / 2));
      if (attacker && attacker !== this) {
        attacker.meter = Math.min(MAX_METER, attacker.meter + move.meter);
      }
      if (this.hp <= 0) {
        this.state = 'ko';
        game.onKO(this, attacker);
      }
      return 'blocked';
    }

    // Clean hit: damage, stun, pushback; a sweep knocks down.
    this.hp = Math.max(0, this.hp - move.damage);
    this.attack = null;
    this.x = Math.max(STAGE_MIN_X, Math.min(STAGE_MAX_X, this.x + away * (5 + move.damage * 0.7)));
    this.meter = Math.min(MAX_METER, this.meter + Math.floor(move.meter / 2));
    if (attacker && attacker !== this) {
      attacker.meter = Math.min(MAX_METER, attacker.meter + move.meter);
    }
    if (this.hp <= 0) {
      this.state = 'ko';
      game.onKO(this, attacker);
      return 'hit';
    }
    if (move.knockdown) {
      this.state = 'down';
      this.stateFrame = DOWN_FRAMES;
    } else {
      this.state = 'hit';
      this.stateFrame = move.hitstun;
    }
    return 'hit';
  }

  // --- drawing -----------------------------------------------------------

  draw(ctx, frame) {
    const c = this.colors;
    const bob = this.state === 'idle' ? Math.sin(frame * 0.08 + this.side * 2) * 2 : 0;
    const groundY = GROUND_Y;

    // Shadow on the floor (shrinks while jumping).
    const airH = Math.max(0, groundY - this.y);
    const shadowScale = Math.max(0.4, 1 - airH / 320);
    ctx.fillStyle = `rgba(0, 0, 0, ${0.35 * shadowScale})`;
    ctx.beginPath();
    ctx.ellipse(this.x, groundY + 8, 38 * shadowScale, 7 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(this.x, this.y + bob * (this.onGround ? 1 : 0));
    ctx.scale(this.facing, 1);

    if (this.isDown) {
      this._drawDown(ctx, c, frame);
      ctx.restore();
      return;
    }

    const h = this.height;
    const crouchK = this.state === 'crouch' ? 0.68 : 1;
    // Attack phase: windup pulls back, the strike lunges forward.
    let lunge = 0;
    let lean = this.state === 'hit' ? -0.22 : this.state === 'block' ? 0.08 : 0;
    if (this.state === 'attack' && this.attack) {
      const m = this.attack;
      if (this.attackFrame < m.startup) {
        lunge = -7;
        lean = -0.06;
      } else if (this.attackFrame < m.startup + m.active) {
        lunge = 14;
        lean = m.key === 'heavy' || m.key === 'finisher' ? 0.2 : 0.12;
      } else {
        lunge = 4;
        lean = 0.05;
      }
      if (m.key === 'finisher') lean = 0.16;
    }
    if (this.state === 'stagger') lean = -0.14;
    ctx.translate(lunge, 0);
    ctx.rotate(lean);

    const hipY = -h * 0.52 * crouchK;
    const shoulderY = -h * 0.86 * crouchK;
    const headY = -h * 0.97 * crouchK;
    const bulk = this.id === 'volt' ? 1.22 : this.id === 'terra' ? 1.45 : this.id === 'nova' ? 1.08 : 1;

    // Nova's cape, flowing behind the torso.
    if (this.id === 'nova') this._drawCape(ctx, c, shoulderY, hipY, frame);

    // Legs: wide stance, boots, knee bend while crouching.
    const legSwing = this.state === 'walk' ? Math.sin(this.walkPhase * 0.45) * 11 : 0;
    ctx.strokeStyle = c.dark;
    ctx.lineCap = 'round';
    if (this.state === 'jump') {
      this._limb(ctx, -7, hipY, -18, -h * 0.18, 10 * bulk);
      this._limb(ctx, 7, hipY, 18, -h * 0.24, 10 * bulk);
      this._boot(ctx, -18, -h * 0.18, c);
      this._boot(ctx, 18, -h * 0.24, c);
    } else if (this.state === 'attack' && this.attack && (this.attack.key === 'kick' || this.attack.key === 'finisher')) {
      // Planted leg + extended striking leg, with a boot.
      this._limb(ctx, -9, hipY, -20, -4, 10 * bulk);
      this._boot(ctx, -20, -4, c);
      ctx.strokeStyle = c.dark;
      const extY = this.attack.key === 'finisher' ? -h * 0.42 : -10;
      const extX = this.attack.key === 'finisher' ? 72 : 62;
      this._limb(ctx, 9, hipY, extX, extY, 11 * bulk);
      ctx.fillStyle = c.trim;
      ctx.beginPath();
      ctx.arc(extX + 4, extY, 8, 0, Math.PI * 2);
      ctx.fill();
      this._boot(ctx, extX + 2, extY, c);
    } else {
      this._limb(ctx, -8, hipY, -12 + legSwing, -2, 10 * bulk);
      this._limb(ctx, 8, hipY, 12 - legSwing, -2, 10 * bulk);
      this._boot(ctx, -12 + legSwing, -2, c);
      this._boot(ctx, 12 - legSwing, -2, c);
    }

    // Torso: shaded jacket with belt, buckle and a chest emblem.
    const torsoW = 36 * bulk;
    const torsoGrad = ctx.createLinearGradient(0, shoulderY, 0, hipY + 6);
    torsoGrad.addColorStop(0, c.body);
    torsoGrad.addColorStop(1, c.dark);
    ctx.fillStyle = torsoGrad;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-torsoW / 2, shoulderY, torsoW, hipY - shoulderY + 6, 10);
    ctx.fill();
    ctx.stroke();
    // Belt + buckle.
    ctx.fillStyle = c.trim;
    ctx.fillRect(-torsoW / 2, hipY - 4, torsoW, 7);
    ctx.fillStyle = c.accent;
    ctx.fillRect(-4, hipY - 5, 9, 9);
    // Chest emblem, one per fighter.
    this._drawEmblem(ctx, c, 2, shoulderY + 16);
    // High collar for Nova, rock pads for Terra, shoulder pads for Volt.
    if (this.id === 'nova') {
      ctx.fillStyle = c.dark;
      ctx.beginPath();
      ctx.roundRect(-torsoW / 2 - 2, shoulderY - 4, torsoW + 4, 12, 5);
      ctx.fill();
    }
    if (this.id === 'volt' || this.id === 'terra') {
      ctx.fillStyle = this.id === 'terra' ? '#6b7c5e' : c.trim;
      ctx.beginPath();
      ctx.arc(-torsoW / 2 + 2, shoulderY + 8, this.id === 'terra' ? 13 : 10, 0, Math.PI * 2);
      ctx.arc(torsoW / 2 - 2, shoulderY + 8, this.id === 'terra' ? 13 : 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.stroke();
    }

    // Head: bigger, with per-fighter hair and a determined face.
    ctx.fillStyle = c.skin;
    ctx.beginPath();
    ctx.arc(4, headY, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.stroke();
    this._drawHair(ctx, c, headY, frame);
    // Eye + brow.
    ctx.fillStyle = '#14101c';
    ctx.beginPath();
    ctx.arc(11, headY - 1, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#14101c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(6, headY - 6);
    ctx.lineTo(15, headY - 5);
    ctx.stroke();
    // Grimace while hit or staggered.
    if (this.state === 'hit' || this.state === 'stagger') {
      ctx.beginPath();
      ctx.moveTo(8, headY + 7);
      ctx.lineTo(13, headY + 5);
      ctx.lineTo(18, headY + 7);
      ctx.stroke();
    }

    // Arms, by state.
    this._drawArms(ctx, c, shoulderY, hipY, frame);

    // Speed lines behind the striking limb during active frames.
    if (this.state === 'attack' && this.attack) {
      const m = this.attack;
      if (this.attackFrame >= m.startup && this.attackFrame < m.startup + m.active) {
        this._drawSpeedLines(ctx, m.key, shoulderY, hipY);
      }
    }

    // Block shimmer: a faint arc in front of the guard.
    if (this.state === 'block') {
      ctx.save();
      ctx.strokeStyle = 'rgba(155, 231, 255, 0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(34, shoulderY + 18, 34, -1.1, 1.1);
      ctx.stroke();
      ctx.restore();
    }

    // Dizzy stars circling the head while staggered after a parry.
    if (this.state === 'stagger') {
      ctx.fillStyle = '#8ef1ff';
      for (let i = 0; i < 3; i++) {
        const a = frame * 0.12 + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(6 + Math.cos(a) * 22, headY - 8 + Math.sin(a) * 7, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();

    // Special glow orb while casting.
    if (this.state === 'attack' && this.attack && this.attack.key === 'special') {
      const glowX = this.x + this.facing * (this.halfWidth + 26);
      const glowY = this.y - this.height * 0.8;
      const pulse = 10 + Math.sin(frame * 0.4) * 4;
      ctx.save();
      ctx.shadowColor = c.trim;
      ctx.shadowBlur = 26;
      ctx.fillStyle = c.accent;
      ctx.beginPath();
      ctx.arc(glowX, glowY, pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _limb(ctx, x1, y1, x2, y2, w) {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  _boot(ctx, x, y, c) {
    ctx.fillStyle = c.dark;
    ctx.beginPath();
    ctx.ellipse(x + 3, y + 2, 9, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawCape(ctx, c, shoulderY, hipY, frame) {
    const wave = Math.sin(frame * 0.1 + this.side) * 6;
    ctx.fillStyle = '#5b21b6';
    ctx.beginPath();
    ctx.moveTo(-14, shoulderY + 4);
    ctx.quadraticCurveTo(-52 + wave, shoulderY + 30, -44 + wave, hipY + 26);
    ctx.lineTo(-20, hipY + 22);
    ctx.closePath();
    ctx.fill();
  }

  _drawEmblem(ctx, c, x, y) {
    ctx.fillStyle = c.accent;
    if (this.id === 'ember') {
      // Flame.
      ctx.beginPath();
      ctx.moveTo(x, y - 7);
      ctx.quadraticCurveTo(x + 7, y + 1, x + 3, y + 6);
      ctx.quadraticCurveTo(x, y + 9, x - 3, y + 6);
      ctx.quadraticCurveTo(x - 7, y + 1, x, y - 7);
      ctx.fill();
    } else if (this.id === 'volt') {
      // Lightning bolt.
      ctx.beginPath();
      ctx.moveTo(x + 2, y - 8);
      ctx.lineTo(x - 4, y + 1);
      ctx.lineTo(x, y + 1);
      ctx.lineTo(x - 2, y + 8);
      ctx.lineTo(x + 4, y - 1);
      ctx.lineTo(x, y - 1);
      ctx.closePath();
      ctx.fill();
    } else if (this.id === 'nova') {
      // Four-point star.
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 - Math.PI / 2;
        const r = i % 2 === 0 ? 8 : 3;
        const px = x + Math.cos(a) * r;
        const py = y + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    } else {
      // Mountain / rock.
      ctx.beginPath();
      ctx.moveTo(x - 8, y + 6);
      ctx.lineTo(x - 2, y - 7);
      ctx.lineTo(x + 2, y - 1);
      ctx.lineTo(x + 5, y - 6);
      ctx.lineTo(x + 8, y + 6);
      ctx.closePath();
      ctx.fill();
    }
  }

  _drawHair(ctx, c, headY, frame) {
    if (this.id === 'ember') {
      // Spiky dark hair + orange headband with flowing tails.
      ctx.fillStyle = '#3a1520';
      ctx.beginPath();
      ctx.arc(2, headY - 3, 13, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-8, headY - 10);
      ctx.lineTo(-14, headY - 22);
      ctx.lineTo(-4, headY - 12);
      ctx.lineTo(2, headY - 24);
      ctx.lineTo(8, headY - 12);
      ctx.lineTo(14, headY - 20);
      ctx.lineTo(14, headY - 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c.trim;
      ctx.fillRect(-9, headY - 9, 26, 4);
      ctx.beginPath();
      ctx.moveTo(-9, headY - 7);
      ctx.lineTo(-28 - Math.sin(frame * 0.12) * 4, headY + 2);
      ctx.lineTo(-26, headY + 8);
      ctx.lineTo(-9, headY - 3);
      ctx.closePath();
      ctx.fill();
    } else if (this.id === 'volt') {
      // Short dark crop + cyan headband.
      ctx.fillStyle = '#101830';
      ctx.beginPath();
      ctx.arc(2, headY - 4, 13, Math.PI * 0.95, Math.PI * 2.05);
      ctx.fill();
      ctx.fillStyle = c.accent;
      ctx.fillRect(-7, headY - 13, 22, 3);
    } else if (this.id === 'nova') {
      // Long violet hair flowing back + gold circlet with a star.
      ctx.fillStyle = '#4c1d95';
      ctx.beginPath();
      ctx.arc(2, headY - 3, 13, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-8, headY - 8);
      ctx.quadraticCurveTo(-30 - Math.sin(frame * 0.1) * 4, headY + 2, -26, headY + 22);
      ctx.lineTo(-12, headY + 16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c.accent;
      ctx.beginPath();
      ctx.arc(4, headY - 12, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-8, headY - 14, 22, 2.5);
    } else {
      // Terra: green mohawk + stone headband.
      ctx.fillStyle = '#2f7a1e';
      ctx.beginPath();
      ctx.moveTo(-8, headY - 8);
      ctx.lineTo(-4, headY - 26);
      ctx.lineTo(0, headY - 12);
      ctx.lineTo(4, headY - 27);
      ctx.lineTo(8, headY - 12);
      ctx.lineTo(12, headY - 24);
      ctx.lineTo(14, headY - 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#8a8f98';
      ctx.fillRect(-9, headY - 9, 26, 4);
    }
  }

  _drawSpeedLines(ctx, key, shoulderY, hipY) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    const yBase = key === 'kick' || key === 'finisher' ? hipY + 6 : shoulderY + 14;
    for (let i = 0; i < 3; i++) {
      const y = yBase - 14 + i * 13;
      ctx.beginPath();
      ctx.moveTo(18, y);
      ctx.lineTo(64, y - 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawArms(ctx, c, shoulderY, hipY, frame) {
    const arm = c.body;
    ctx.strokeStyle = arm;
    ctx.lineCap = 'round';
    const guardY = shoulderY + 16;
    const fist = (x, y, r = 7) => {
      ctx.fillStyle = c.trim;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c.skin;
      ctx.beginPath();
      ctx.arc(x, y, r - 2.5, 0, Math.PI * 2);
      ctx.fill();
    };
    if (this.state === 'attack' && this.attack) {
      const m = this.attack;
      const ext = this.attackFrame >= m.startup ? 1 : 0.45;
      if (m.key === 'light') {
        // Straight jab, rear fist tucked at the chin.
        this._limb(ctx, 6, guardY, 6 + 56 * ext, guardY - 2, 9);
        fist(6 + 56 * ext, guardY - 2);
        this._limb(ctx, -4, guardY + 4, 8, guardY + 12, 9);
        fist(8, guardY + 12, 6);
      } else if (m.key === 'light2') {
        // Rear cross: the other arm drives through.
        this._limb(ctx, -2, guardY + 2, -2 + 60 * ext, guardY - 6, 9);
        fist(-2 + 60 * ext, guardY - 6);
        this._limb(ctx, 6, guardY, 16, guardY + 12, 9);
        fist(16, guardY + 12, 6);
      } else if (m.key === 'heavy') {
        // Big overhead swing: raised high in windup, crashing down.
        const up = this.attackFrame < m.startup;
        const hx = up ? 32 : 58 * ext;
        const hy = up ? guardY - 40 : guardY + 2;
        this._limb(ctx, 6, guardY, hx, hy, 11);
        fist(hx, hy, 9);
        this._limb(ctx, -4, guardY + 4, 10, guardY + 14, 9);
        fist(10, guardY + 14, 6);
      } else if (m.key === 'finisher') {
        // Spinning roundhouse: both arms flung wide for balance.
        this._limb(ctx, 6, guardY, 34, guardY - 30, 9);
        fist(34, guardY - 30);
        this._limb(ctx, -4, guardY + 4, -30, guardY - 18, 9);
        fist(-30, guardY - 18);
      } else if (m.key === 'kick') {
        // Arms brace back during a sweep.
        this._limb(ctx, 6, guardY, -16, guardY + 10, 9);
        this._limb(ctx, -4, guardY + 2, -20, guardY + 16, 9);
      } else {
        // Special: both hands forward, palms together.
        this._limb(ctx, 6, guardY, 46, guardY - 6, 9);
        this._limb(ctx, -2, guardY + 6, 42, guardY + 2, 9);
        fist(48, guardY - 4);
      }
      return;
    }
    if (this.state === 'block') {
      // Forearms crossed in front of the face.
      ctx.strokeStyle = c.skin;
      this._limb(ctx, 4, guardY, 24, guardY - 28, 9);
      this._limb(ctx, -2, guardY + 6, 22, guardY - 14, 9);
      return;
    }
    if (this.state === 'hit' || this.state === 'stagger') {
      // Arms flung up and back, plus impact stars near the head.
      this._limb(ctx, 6, guardY, -14, guardY - 28, 9);
      this._limb(ctx, -4, guardY + 4, -22, guardY - 12, 9);
      ctx.fillStyle = '#ffd166';
      for (let i = 0; i < 3; i++) {
        const a = frame * 0.15 + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(10 + Math.cos(a) * 20, -this.height * 0.95 + Math.sin(a) * 8, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    if (this.state === 'win') {
      // One fist raised in victory.
      const wave = Math.sin(frame * 0.1) * 4;
      this._limb(ctx, 6, guardY, 28, guardY - 50 + wave, 9);
      fist(28, guardY - 50 + wave, 8);
      this._limb(ctx, -4, guardY + 4, 8, guardY + 14, 9);
      fist(8, guardY + 14, 6);
      return;
    }
    if (this.state === 'crouch') {
      this._limb(ctx, 6, guardY + 8, 22, guardY + 18, 9);
      this._limb(ctx, -4, guardY + 10, 14, guardY + 22, 9);
      return;
    }
    // Guard: fists up in front of the chest.
    const sway = this.state === 'idle' ? Math.sin(frame * 0.08 + this.side) * 1.5 : 0;
    this._limb(ctx, 6, guardY, 22, guardY - 12 + sway, 9);
    this._limb(ctx, -4, guardY + 4, 16, guardY + 2 + sway, 9);
    fist(22, guardY - 12 + sway, 6.5);
    fist(16, guardY + 2 + sway, 6.5);
  }

  _drawDown(ctx, c, frame) {
    // Lying flat on the rooftop, head toward the side faced.
    const h = this.height;
    ctx.fillStyle = c.body;
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-h * 0.45, -16, h * 0.9, 26, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = c.skin;
    ctx.beginPath();
    ctx.arc(h * 0.48, -4, 13, 0, Math.PI * 2);
    ctx.fill();
    // X eyes when KO'd.
    if (this.state === 'ko') {
      ctx.strokeStyle = '#14101c';
      ctx.lineWidth = 2;
      const ex = h * 0.48;
      ctx.beginPath();
      ctx.moveTo(ex - 4, -8);
      ctx.lineTo(ex + 4, 0);
      ctx.moveTo(ex + 4, -8);
      ctx.lineTo(ex - 4, 0);
      ctx.stroke();
      // Dizzy stars circling overhead.
      for (let i = 0; i < 3; i++) {
        const a = frame * 0.08 + (i * Math.PI * 2) / 3;
        const sx = ex + Math.cos(a) * 22;
        const sy = -26 + Math.sin(a) * 8;
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.arc(sx, sy, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Legs stretched out.
    ctx.strokeStyle = c.dark;
    ctx.lineCap = 'round';
    this._limb(ctx, -h * 0.45, -4, -h * 0.45 - 26, 2, 10);
    this._limb(ctx, -h * 0.45, 6, -h * 0.45 - 22, 8, 10);
  }
}
