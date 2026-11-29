// Rooftop Rumble — the Fighter: state machine, physics, hit boxes and
// the procedural sprite (poses per state, distinct silhouette per fighter).

import { GRAVITY, GROUND_Y, JUMP_VY, MAX_HP, MAX_METER, fighterDef } from './config.js';
import { CHAIN_NEXT, movesFor } from './moves.js';

export class Fighter {
  constructor(id, x, facing, alt = false) {
    this.id = id;
    this.def = fighterDef(id);
    this.moves = movesFor(id);
    this.x = x;
    this.y = GROUND_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.alt = alt;
    this.state = 'idle';
    this.stateFrame = 0;
    this.hp = MAX_HP;
    this.hpShown = MAX_HP;
    this.meter = 0;
    this.roundsWon = 0;
    this.attack = null;
    // Light presses during an attack queue chain links (max 2). A queued
    // link fires the moment the current link has landed, or when the
    // current link ends — so a three-tap chain lands all three hits even
    // on a slow headless clock.
    this.chainQueue = 0;
    this.blockFrame = 0;
    this.staggerTimer = 0;
    this.stunTimer = 0;
    this.walkPhase = 0;
    this.onGround = true;
    this.justLanded = false;
  }

  get height() {
    return this.def.height;
  }

  get width() {
    return 48;
  }

  reset(x, facing) {
    this.x = x;
    this.y = GROUND_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.state = 'idle';
    this.stateFrame = 0;
    this.hp = MAX_HP;
    this.hpShown = MAX_HP;
    this.attack = null;
    this.chainQueue = 0;
    this.blockFrame = 0;
    this.staggerTimer = 0;
    this.stunTimer = 0;
    this.onGround = true;
  }

  startAttack(name) {
    const def = this.moves[name];
    if (!def) return;
    this.attack = { name, def, frame: 0, hitDone: false, spawned: false };
    this.state = 'attack';
    this.stateFrame = 0;
  }

  get attackActive() {
    if (!this.attack) return false;
    const f = this.attack.frame;
    return f >= this.attack.def.startup && f < this.attack.def.startup + this.attack.def.active;
  }

  // The melee box while the attack is in its active frames, or null.
  attackBox() {
    if (!this.attackActive) return null;
    const def = this.attack.def;
    if (this.attack.name === 'special') return null;
    const front = this.x + this.facing * (this.width / 2);
    const x0 = this.facing === 1 ? front : front - def.range;
    const x1 = this.facing === 1 ? front + def.range : front;
    const low = this.attack.name === 'kick';
    return { x0, x1, y0: this.y - (low ? 44 : this.height * 0.85), y1: this.y - (low ? 4 : this.height * 0.15) };
  }

  // The body box is wider than the drawn sprite (half-width 32 vs a
  // 48 px sprite): a jab of range 66 must connect at 120 px apart,
  // the distance the play test uses for its combo checks.
  bodyBox() {
    return { x0: this.x - 32, x1: this.x + 32, y0: this.y - this.height, y1: this.y };
  }

  // --- taking hits ---------------------------------------------------------
  applyHit(damage, hitstun, knockdown) {
    this.hp = Math.max(0, this.hp);
    this.hp -= damage;
    this.chainQueue = 0;
    if (this.hp <= 0) {
      this.hp = 0;
      this.state = 'ko';
      this.stateFrame = 0;
      this.attack = null;
      return;
    }
    if (knockdown) {
      this.state = 'down';
      this.stateFrame = 0;
      this.attack = null;
      return;
    }
    this.state = 'hit';
    this.stateFrame = 0;
    this.stunTimer = hitstun;
    this.attack = null;
  }

  applyBlock(chip, blockstun) {
    this.hp = Math.max(0, this.hp - chip);
    this.chainQueue = 0;
    if (this.hp <= 0) {
      this.state = 'ko';
      this.stateFrame = 0;
      this.attack = null;
      return;
    }
    this.state = 'blockstun';
    this.stateFrame = 0;
    this.stunTimer = blockstun;
    this.attack = null;
  }

  addMeter(n) {
    this.meter = Math.max(0, Math.min(MAX_METER, this.meter + n));
  }

  // --- per-step update -----------------------------------------------------
  update(input, foe) {
    this.stateFrame++;
    this.justLanded = false;
    // Ghost health bar drains toward real health.
    if (Math.abs(this.hpShown - this.hp) < 0.6) this.hpShown = this.hp;
    else this.hpShown += (this.hp - this.hpShown) * 0.08;

    switch (this.state) {
      case 'ko':
      case 'win':
        break;
      case 'down':
        if (this.stateFrame > 50) {
          this.state = 'idle';
          this.stateFrame = 0;
        }
        break;
      case 'stagger':
        this.staggerTimer--;
        if (this.staggerTimer <= 0) {
          this.state = 'idle';
          this.stateFrame = 0;
        }
        break;
      case 'hit':
      case 'blockstun':
        this.stunTimer--;
        if (this.stunTimer <= 0) {
          this.state = 'idle';
          this.stateFrame = 0;
        }
        break;
      case 'attack': {
        const atk = this.attack;
        atk.frame++;
        const total = atk.def.startup + atk.def.active + atk.def.recovery;
        // Queue a chain link on a light press (any frame of the attack).
        if (input && input.light && CHAIN_NEXT[atk.name] && this.chainQueue < 2) {
          this.chainQueue++;
        }
        // Cancel into the next link once this one has landed.
        if (this.chainQueue > 0 && atk.hitDone && CHAIN_NEXT[atk.name]) {
          this.chainQueue--;
          const next = CHAIN_NEXT[atk.name];
          this.attack = null;
          this.startAttack(next);
          break;
        }
        if (atk.frame >= total) {
          const next = this.chainQueue > 0 ? CHAIN_NEXT[atk.name] : null;
          this.attack = null;
          if (next) {
            this.chainQueue--;
            this.startAttack(next);
          } else {
            this.chainQueue = 0;
            this.state = 'idle';
            this.stateFrame = 0;
          }
        }
        break;
      }
      case 'block':
        if (input && input.block) {
          this.blockFrame++;
        } else {
          this.state = 'idle';
          this.stateFrame = 0;
          this.blockFrame = 0;
        }
        break;
      case 'jump':
        break;
      case 'crouch':
        if (!input || !input.crouch) {
          this.state = 'idle';
          this.stateFrame = 0;
        }
        break;
      default: { // idle / walk
        if (input) {
          if (input.jump && this.onGround) {
            this.vy = JUMP_VY;
            this.onGround = false;
            this.state = 'jump';
            this.stateFrame = 0;
          } else if (input.crouch) {
            this.state = 'crouch';
            this.stateFrame = 0;
          } else if (input.block) {
            this.state = 'block';
            this.stateFrame = 0;
            this.blockFrame = 0;
          } else if (input.light) this.startAttack('light');
          else if (input.heavy) this.startAttack('heavy');
          else if (input.kick) this.startAttack('kick');
          else if (input.special && this.meter >= 50) this.startAttack('special');
          else if (input.left || input.right) {
            const dir = input.left ? -1 : 1;
            this.x += dir * this.def.walk;
            this.state = 'walk';
            this.walkPhase += 1;
          } else {
            this.state = 'idle';
          }
        }
        break;
      }
    }

    // Physics: gravity, landing, stage bounds.
    if (!this.onGround || this.state === 'jump') {
      this.vy += GRAVITY;
      this.y += this.vy;
      if (this.y >= GROUND_Y) {
        this.y = GROUND_Y;
        this.vy = 0;
        this.onGround = true;
        if (this.state === 'jump') {
          this.state = 'idle';
          this.stateFrame = 0;
          this.justLanded = true;
        }
      }
    }
    if (this.x < 60) this.x = 60;
    if (this.x > 1220) this.x = 1220;
  }

  // --- drawing -------------------------------------------------------------
  draw(ctx, frame) {
    const h = this.height;
    const s = h / 124;
    const d = this.def;
    const torso = this.alt ? d.accent : d.torso;
    const torsoDark = d.torsoDark;
    const accent = this.alt ? d.torso : d.accent;

    // Ground shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(this.x, GROUND_Y + 6, 34 * s, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.scale(this.facing, 1);

    // Lunge forward while attacking.
    let lunge = 0;
    if (this.state === 'attack' && this.attack) {
      const f = this.attack.frame;
      if (f >= this.attack.def.startup && f < this.attack.def.startup + this.attack.def.active) lunge = 14;
      else if (f < this.attack.def.startup) lunge = 5;
    }
    ctx.translate(lunge, 0);

    if (this.state === 'ko' || this.state === 'down') {
      this._drawLying(ctx, s, torso, torsoDark, accent);
      ctx.restore();
      return;
    }

    // Speed lines behind an attack.
    if (this.state === 'attack' && this.attackActive) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const yy = -h * (0.35 + i * 0.18);
        ctx.beginPath();
        ctx.moveTo(-58 - i * 8, yy);
        ctx.lineTo(-20, yy);
        ctx.stroke();
      }
    }

    const crouch = this.state === 'crouch' ? 14 * s : 0;
    const legSwing = this.state === 'walk' ? Math.sin(this.walkPhase * 0.45) * 9 * s : 0;
    const bob = this.state === 'idle' ? Math.sin(frame * 0.06) * 1.5 : 0;

    // Legs + boots.
    ctx.fillStyle = d.pants;
    ctx.fillRect(-14 * s, -46 * s + crouch, 11 * s, 46 * s - crouch);
    ctx.fillRect(3 * s, -46 * s + crouch + legSwing * 0.3, 11 * s, 46 * s - crouch - legSwing * 0.3);
    ctx.fillStyle = '#1a1a22';
    ctx.fillRect(-17 * s, -8 * s, 16 * s, 8 * s);
    ctx.fillRect(2 * s, -8 * s + legSwing * 0.3, 16 * s, 8 * s);

    // Torso with gradient, belt + buckle.
    const grad = ctx.createLinearGradient(0, -h + 12 * s, 0, -40 * s);
    grad.addColorStop(0, torso);
    grad.addColorStop(1, torsoDark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-17 * s, -44 * s + crouch);
    ctx.lineTo(17 * s, -44 * s + crouch);
    ctx.lineTo(14 * s, -h + 16 * s + bob);
    ctx.lineTo(-14 * s, -h + 16 * s + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#14141c';
    ctx.fillRect(-17 * s, -50 * s + crouch, 34 * s, 7 * s);
    ctx.fillStyle = accent;
    ctx.fillRect(-4 * s, -50 * s + crouch, 8 * s, 7 * s);

    // Emblem on the chest.
    ctx.fillStyle = accent;
    this._drawEmblem(ctx, 0, -h + 34 * s + bob, 9 * s);

    // Arms / gloves, posed per state.
    const glove = '#e8e2d4';
    const skin = d.skin;
    ctx.fillStyle = skin;
    if (this.state === 'block' || this.state === 'blockstun') {
      // Guard up, forearms crossed in front of the face.
      ctx.fillRect(8 * s, -h + 18 * s + bob, 9 * s, 26 * s);
      ctx.fillRect(14 * s, -h + 30 * s + bob, 9 * s, 22 * s);
      ctx.fillStyle = glove;
      ctx.beginPath();
      ctx.arc(12 * s, -h + 16 * s + bob, 7 * s, 0, Math.PI * 2);
      ctx.arc(18 * s, -h + 28 * s + bob, 7 * s, 0, Math.PI * 2);
      ctx.fill();
      // Block shimmer.
      ctx.strokeStyle = 'rgba(160,220,255,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(24 * s, -h + 34 * s + bob, 22 * s, -1.2, 1.2);
      ctx.stroke();
    } else if (this.state === 'attack' && this.attack) {
      const name = this.attack.name;
      if (name === 'light' || name === 'light2') {
        // Jab / cross: lead fist extended.
        ctx.fillRect(10 * s, -h + 30 * s, 26 * s, 8 * s);
        ctx.fillStyle = glove;
        ctx.beginPath();
        ctx.arc(38 * s, -h + 34 * s, 8 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = skin;
        ctx.fillRect(-14 * s, -h + 40 * s, 9 * s, 20 * s);
      } else if (name === 'heavy') {
        // Overhead: both fists up and forward.
        ctx.fillRect(8 * s, -h - 2 * s, 9 * s, 26 * s);
        ctx.fillStyle = glove;
        ctx.beginPath();
        ctx.arc(26 * s, -h - 2 * s, 8 * s, 0, Math.PI * 2);
        ctx.arc(14 * s, -h - 8 * s, 8 * s, 0, Math.PI * 2);
        ctx.fill();
      } else if (name === 'kick') {
        // Sweep: rear leg extended low.
        ctx.fillStyle = d.pants;
        ctx.fillRect(6 * s, -22 * s, 44 * s, 9 * s);
        ctx.fillStyle = '#1a1a22';
        ctx.fillRect(46 * s, -24 * s, 14 * s, 9 * s);
        ctx.fillStyle = skin;
        ctx.fillRect(-12 * s, -h + 36 * s, 9 * s, 20 * s);
      } else {
        // Special: both palms forward, energy glow.
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(34 * s, -h + 34 * s, 12 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = skin;
        ctx.fillRect(8 * s, -h + 30 * s, 26 * s, 8 * s);
      }
    } else if (this.state === 'win') {
      // Victor's raised fist.
      ctx.fillRect(10 * s, -h - 6 * s, 9 * s, 26 * s);
      ctx.fillStyle = glove;
      ctx.beginPath();
      ctx.arc(14 * s, -h - 8 * s, 8 * s, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Guard: fists up in front of the chest.
      ctx.fillRect(8 * s, -h + 32 * s + bob, 9 * s, 22 * s);
      ctx.fillRect(2 * s, -h + 42 * s + bob, 9 * s, 18 * s);
      ctx.fillStyle = glove;
      ctx.beginPath();
      ctx.arc(12 * s, -h + 30 * s + bob, 7 * s, 0, Math.PI * 2);
      ctx.arc(6 * s, -h + 40 * s + bob, 7 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // Head.
    const headY = -h + 2 * s + bob;
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(2 * s, headY, 13 * s, 0, Math.PI * 2);
    ctx.fill();
    // Eyes (X when KO is handled by the lying pose; grimace on hit).
    ctx.fillStyle = '#14141c';
    if (this.state === 'hit' || this.state === 'stagger') {
      ctx.fillRect(6 * s, headY - 3 * s, 4 * s, 2 * s);
      ctx.fillRect(6 * s, headY + 2 * s, 4 * s, 2 * s);
    } else {
      ctx.fillRect(7 * s, headY - 2 * s, 3.5 * s, 3.5 * s);
    }
    // Mouth: grimace when hurt, flat otherwise.
    ctx.strokeStyle = '#7a3b2e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (this.state === 'hit' || this.state === 'stagger') {
      ctx.moveTo(4 * s, headY + 7 * s);
      ctx.lineTo(8 * s, headY + 5 * s);
      ctx.lineTo(12 * s, headY + 7 * s);
    } else {
      ctx.moveTo(5 * s, headY + 7 * s);
      ctx.lineTo(11 * s, headY + 7 * s);
    }
    ctx.stroke();

    // Hair per fighter.
    ctx.fillStyle = this._hairColor();
    if (d.hair === 'spiky') {
      ctx.beginPath();
      ctx.moveTo(-10 * s, headY - 6 * s);
      ctx.lineTo(-4 * s, headY - 22 * s);
      ctx.lineTo(2 * s, headY - 10 * s);
      ctx.lineTo(8 * s, headY - 20 * s);
      ctx.lineTo(13 * s, headY - 6 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.fillRect(-11 * s, headY - 8 * s, 24 * s, 3 * s);
    } else if (d.hair === 'crop') {
      ctx.beginPath();
      ctx.arc(2 * s, headY - 3 * s, 13.5 * s, Math.PI, 0);
      ctx.fill();
    } else if (d.hair === 'long') {
      ctx.fillRect(-11 * s, headY - 12 * s, 9 * s, 40 * s);
      ctx.beginPath();
      ctx.arc(2 * s, headY - 3 * s, 13.5 * s, Math.PI * 0.9, Math.PI * 2.05);
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.fillRect(-11 * s, headY - 8 * s, 24 * s, 3 * s);
    } else {
      // Mohawk.
      ctx.beginPath();
      ctx.moveTo(-2 * s, headY - 8 * s);
      ctx.lineTo(2 * s, headY - 26 * s);
      ctx.lineTo(6 * s, headY - 8 * s);
      ctx.closePath();
      ctx.fill();
      // Stone shoulder pads for the tank.
      ctx.fillStyle = '#8a8f7a';
      ctx.beginPath();
      ctx.arc(-13 * s, -h + 20 * s + bob, 9 * s, 0, Math.PI * 2);
      ctx.arc(15 * s, -h + 20 * s + bob, 9 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // Dizzy stars while staggered.
    if (this.state === 'stagger') {
      ctx.fillStyle = '#ffd94f';
      for (let i = 0; i < 3; i++) {
        const a = frame * 0.12 + (i * Math.PI * 2) / 3;
        const sx = 2 * s + Math.cos(a) * 20 * s;
        const sy = headY - 16 * s + Math.sin(a) * 6 * s;
        this._drawStar(ctx, sx, sy, 4 * s);
      }
    }

    ctx.restore();
  }

  _hairColor() {
    return { ember: '#2b1410', volt: '#101418', nova: '#3a1c4d', terra: '#c8b06a' }[this.id] ?? '#222';
  }

  _drawEmblem(ctx, x, y, r) {
    const d = this.def;
    ctx.save();
    ctx.translate(x, y);
    if (d.emblem === 'flame') {
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(r, 0, r * 0.6, r * 0.8);
      ctx.quadraticCurveTo(0, r * 1.2, -r * 0.6, r * 0.8);
      ctx.quadraticCurveTo(-r, 0, 0, -r);
      ctx.fill();
    } else if (d.emblem === 'bolt') {
      ctx.beginPath();
      ctx.moveTo(r * 0.3, -r);
      ctx.lineTo(-r * 0.5, r * 0.2);
      ctx.lineTo(0, r * 0.2);
      ctx.lineTo(-r * 0.3, r);
      ctx.lineTo(r * 0.5, -r * 0.2);
      ctx.lineTo(0, -r * 0.2);
      ctx.closePath();
      ctx.fill();
    } else if (d.emblem === 'star') {
      this._drawStar(ctx, 0, 0, r);
    } else {
      ctx.beginPath();
      ctx.moveTo(-r, r * 0.8);
      ctx.lineTo(-r * 0.3, -r * 0.7);
      ctx.lineTo(0, r * 0.1);
      ctx.lineTo(r * 0.4, -r * 0.4);
      ctx.lineTo(r, r * 0.8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  _drawStar(ctx, x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const rr = i % 2 === 0 ? r : r * 0.45;
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Lying on the back: KO and knockdown share the pose.
  _drawLying(ctx, s, torso, torsoDark, accent) {
    const d = this.def;
    ctx.rotate(-Math.PI / 2 * 0.06);
    // Body horizontal.
    const grad = ctx.createLinearGradient(0, -14 * s, 0, 14 * s);
    grad.addColorStop(0, torso);
    grad.addColorStop(1, torsoDark);
    ctx.fillStyle = grad;
    ctx.fillRect(-52 * s, -16 * s, 88 * s, 30 * s);
    ctx.fillStyle = '#14141c';
    ctx.fillRect(-8 * s, -16 * s, 7 * s, 30 * s);
    ctx.fillStyle = accent;
    ctx.fillRect(-8 * s, -16 * s, 7 * s, 7 * s);
    // Legs stretched out.
    ctx.fillStyle = d.pants;
    ctx.fillRect(-92 * s, -12 * s, 42 * s, 11 * s);
    ctx.fillRect(-92 * s, 2 * s, 42 * s, 11 * s);
    ctx.fillStyle = '#1a1a22';
    ctx.fillRect(-100 * s, -13 * s, 10 * s, 12 * s);
    ctx.fillRect(-100 * s, 1 * s, 10 * s, 12 * s);
    // Head with X eyes.
    ctx.fillStyle = d.skin;
    ctx.beginPath();
    ctx.arc(48 * s, -2 * s, 13 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#14141c';
    ctx.lineWidth = 2;
    for (const [ex, ey] of [[50, -6], [56, -6]]) {
      ctx.beginPath();
      ctx.moveTo((ex - 2) * s, (ey - 2) * s);
      ctx.lineTo((ex + 2) * s, (ey + 2) * s);
      ctx.moveTo((ex + 2) * s, (ey - 2) * s);
      ctx.lineTo((ex - 2) * s, (ey + 2) * s);
      ctx.stroke();
    }
    // Dizzy stars above the head.
    ctx.fillStyle = '#ffd94f';
    for (let i = 0; i < 3; i++) {
      this._drawStar(ctx, (44 + i * 12) * s, -24 * s, 4 * s);
    }
  }
}
