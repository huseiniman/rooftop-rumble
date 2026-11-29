// Rooftop Rumble — the Game: states (title/select/intro/fight/roundEnd/
// matchEnd/moves/training), melee + projectile resolution, combos, parry,
// rounds, timer, hitstop/shake, staged screenshots and rendering.

import {
  COMBO_WINDOW, FIGHTER_ORDER, GROUND_Y, INTRO_FRAMES, MAX_HP, MAX_METER,
  PARRY_METER, PARRY_STAGGER, PARRY_WINDOW, ROUND_END_FRAMES, ROUND_TIME,
  ROUNDS_TO_WIN, STAGE_ORDER, TRAINING_KEY, VIEW_H, VIEW_W, fighterDef, stageDef,
} from './config.js';
import { Fighter } from './fighter.js';
import { AiController } from './ai.js';
import { AudioEngine } from './audio.js';
import { Input } from './input.js';
import { Particles } from './particles.js';
import { drawStage } from './stage.js';
import { drawHUD, drawMoveList, drawTrainingHUD } from './hud.js';
import { PROJECTILES, comboScaledDamage } from './moves.js';

const MIN_BODY_DIST = 56;

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.input = new Input();
    this.audio = new AudioEngine();
    this.particles = new Particles();
    this.frame = 0;
    this.state = 'title';
    this.mode = '2p';
    this.stageId = 'dusk';
    this.p1Choice = 'ember';
    this.p2Choice = 'volt';
    this.p1Confirmed = false;
    this.p2Confirmed = false;
    this.p1 = new Fighter('ember', 440, 1);
    this.p2 = new Fighter('volt', 840, -1, true);
    this.ai = null;
    this.projectiles = [];
    this.combo = { p1: { count: 0, timer: 0 }, p2: { count: 0, timer: 0 } };
    this.timerFrames = ROUND_TIME * 60;
    this.round = 1;
    this.roundTimer = 0;
    this.banner = null;
    this.paused = false;
    this.showMoves = false;
    this.hitstop = 0;
    this.shake = 0;
    this.training = { dummyMode: 'still', lastMove: null, dummyTimer: 0 };
    this.frozen = false;
    this.returnTo = 'title';
    this._matchWinner = null;
  }

  // --- state transitions ---------------------------------------------------
  _toTitle() {
    this.state = 'title';
    this.paused = false;
    this.showMoves = false;
    this.banner = null;
    this.audio.stopMusic();
  }

  _toSelect(mode) {
    this.mode = mode;
    this.state = 'select';
    this.p1Choice = 'ember';
    this.p2Choice = 'volt';
    this.p1Confirmed = false;
    // The CPU picks its fighter itself; only the player confirms.
    this.p2Confirmed = mode === 'cpu';
    this.audio.ensure();
    this.audio.startMusic();
    this.audio.uiClick();
  }

  _freshMatch() {
    this.p1 = new Fighter(this.p1Choice, 440, 1);
    this.p2 = new Fighter(this.p2Choice, 840, -1, true);
    this.round = 1;
    this.combo = { p1: { count: 0, timer: 0 }, p2: { count: 0, timer: 0 } };
    this.projectiles = [];
    this._matchWinner = null;
    if (this.mode === 'cpu') this.ai = new AiController(this.p2, this.p1);
    else this.ai = null;
  }

  startIntro() {
    // A new round: fresh positions, same round scores, meter carries over.
    const m1 = this.p1.meter;
    const m2 = this.p2.meter;
    const w1 = this.p1.roundsWon;
    const w2 = this.p2.roundsWon;
    this.p1 = new Fighter(this.p1Choice, 440, 1);
    this.p2 = new Fighter(this.p2Choice, 840, -1, true);
    this.p1.meter = m1;
    this.p2.meter = m2;
    this.p1.roundsWon = w1;
    this.p2.roundsWon = w2;
    if (this.mode === 'cpu' && this.ai) {
      this.ai.me = this.p2;
      this.ai.foe = this.p1;
      this.ai.plan.until = 0;
    }
    this.combo = { p1: { count: 0, timer: 0 }, p2: { count: 0, timer: 0 } };
    this.projectiles = [];
    this.timerFrames = ROUND_TIME * 60;
    this.roundTimer = 0;
    this.state = 'intro';
    this.banner = { title: `ROUND ${this.round}`, color: '#ffffff' };
    this.audio.bell();
  }

  startTraining() {
    this.state = 'training';
    this.p1 = new Fighter(this.p1Choice, 440, 1);
    this.p2 = new Fighter(this.p2Choice, 840, -1, true);
    this.combo = { p1: { count: 0, timer: 0 }, p2: { count: 0, timer: 0 } };
    this.projectiles = [];
    this.training = { dummyMode: 'still', lastMove: null, dummyTimer: 0 };
    this.banner = null;
    this.audio.ensure();
    this.audio.startMusic();
    this.audio.uiClick();
  }

  resetTraining() {
    this.p1.reset(440, 1);
    this.p2.reset(840, -1);
    this.combo = { p1: { count: 0, timer: 0 }, p2: { count: 0, timer: 0 } };
    this.projectiles = [];
    this.training.lastMove = null;
    this.training.dummyTimer = 0;
  }

  cycleDummy() {
    const modes = ['still', 'block', 'jump'];
    const i = modes.indexOf(this.training.dummyMode);
    this.training.dummyMode = modes[(i + 1) % modes.length];
    this.audio.uiClick();
  }

  cycleStage() {
    const i = STAGE_ORDER.indexOf(this.stageId);
    this.stageId = STAGE_ORDER[(i + 1) % STAGE_ORDER.length];
    this.audio.uiClick();
  }

  // --- main step -----------------------------------------------------------
  update() {
    this.frame++;
    this.input.pollPadMenu();
    // Whether this step is frozen by hitstop (read before the switch:
    // the step that spends the last hitstop frame is still frozen).
    const frozen = this.hitstop > 0 && (this.state === 'fight' || this.state === 'training');
    switch (this.state) {
      case 'title': this._updateTitle(); break;
      case 'select': this._updateSelect(); break;
      case 'intro': this._updateIntro(); break;
      case 'fight': this._updateFight(); break;
      case 'roundEnd': this._updateRoundEnd(); break;
      case 'matchEnd': this._updateMatchEnd(); break;
      case 'moves': this._updateMoves(); break;
      case 'training': this._updateTraining(); break;
      default: break;
    }
    // Keys pressed during hitstop are kept, not dropped: endFrame
    // would clear them while the simulation is frozen, and a chain tap
    // landing inside hitstop would be lost. They fire on the next live
    // step instead — the same buffering the pad edges already get,
    // because readInputs is not called while frozen.
    if (!frozen) this.input.endFrame();
  }

  _updateTitle() {
    const inp = this.input;
    if (inp.justPressed('Digit1') || inp.padConfirmPressed(0)) this._toSelect('2p');
    else if (inp.justPressed('Digit2')) this._toSelect('cpu');
    else if (inp.justPressed('Digit3') || inp.justPressed('KeyH')) {
      this.returnTo = 'title';
      this.state = 'moves';
      this.audio.uiClick();
    } else if (inp.justPressed(TRAINING_KEY)) this.startTraining();
    else if (inp.justPressed('KeyM')) this.audio.setMuted(!this.audio.muted);
  }

  _updateSelect() {
    const inp = this.input;
    if (inp.justPressed('KeyD')) {
      const i = FIGHTER_ORDER.indexOf(this.p1Choice);
      this.p1Choice = FIGHTER_ORDER[(i + 1) % FIGHTER_ORDER.length];
      this.audio.uiClick();
    }
    if (inp.justPressed('KeyA')) {
      const i = FIGHTER_ORDER.indexOf(this.p1Choice);
      this.p1Choice = FIGHTER_ORDER[(i + FIGHTER_ORDER.length - 1) % FIGHTER_ORDER.length];
      this.audio.uiClick();
    }
    if (inp.justPressed('ArrowRight')) {
      const i = FIGHTER_ORDER.indexOf(this.p2Choice);
      this.p2Choice = FIGHTER_ORDER[(i + 1) % FIGHTER_ORDER.length];
      this.audio.uiClick();
    }
    if (inp.justPressed('ArrowLeft')) {
      const i = FIGHTER_ORDER.indexOf(this.p2Choice);
      this.p2Choice = FIGHTER_ORDER[(i + FIGHTER_ORDER.length - 1) % FIGHTER_ORDER.length];
      this.audio.uiClick();
    }
    if (inp.justPressed('KeyT') || inp.padStagePressed(0) || inp.padStagePressed(1)) this.cycleStage();
    if (inp.justPressed('KeyF') || inp.padConfirmPressed(0)) {
      this.p1Confirmed = true;
      this.audio.uiClick();
    }
    if (inp.justPressed('Comma') || inp.padConfirmPressed(1)) {
      this.p2Confirmed = true;
      this.audio.uiClick();
    }
    if (inp.justPressed('Escape')) {
      this._toTitle();
      return;
    }
    if (this.p1Confirmed && this.p2Confirmed) {
      this._freshMatch();
      this.startIntro();
    }
  }

  _updateIntro() {
    if (this.input.justPressed('Escape')) {
      this._toTitle();
      return;
    }
    this.roundTimer++;
    if (this.roundTimer === 70) this.banner = { title: 'FIGHT!', color: '#ffd94f' };
    if (this.roundTimer >= INTRO_FRAMES) {
      this.state = 'fight';
      this.banner = null;
    }
  }

  _updateRoundEnd() {
    if (this.input.justPressed('Escape')) {
      this._toTitle();
      return;
    }
    this.roundTimer++;
    this.particles.update();
    if (this.roundTimer >= ROUND_END_FRAMES) {
      if (this._matchWinner) {
        this.state = 'matchEnd';
        this.banner = { title: `${fighterDef(this._matchWinner.id).name} WINS`, color: '#ffd94f', sub: 'Press R to rematch  •  Esc for menu' };
      } else {
        this.round++;
        this.startIntro();
      }
    }
  }

  _updateMatchEnd() {
    if (this.input.justPressed('KeyR')) {
      this._freshMatch();
      this.startIntro();
    } else if (this.input.justPressed('Escape')) {
      this._toTitle();
    }
  }

  _updateMoves() {
    const inp = this.input;
    if (inp.justPressed('Digit3') || inp.justPressed('KeyH') || inp.justPressed('Escape') || inp.justPressed('Enter')) {
      this.state = this.returnTo;
      this.audio.uiClick();
    }
  }

  // --- fight -----------------------------------------------------------------
  _updateFight() {
    const inp = this.input;
    if (this.paused) {
      if (inp.justPressed('KeyP')) {
        this.paused = false;
        this.showMoves = false;
      } else if (inp.justPressed('KeyH')) {
        this.showMoves = !this.showMoves;
      } else if (inp.justPressed('Escape')) {
        this._toTitle();
      }
      return;
    }
    if (inp.justPressed('KeyP')) {
      this.paused = true;
      this.showMoves = false;
      return;
    }
    if (inp.justPressed('KeyM')) this.audio.setMuted(!this.audio.muted);
    if (inp.justPressed('Escape')) {
      this._toTitle();
      return;
    }
    if (inp.justPressed('KeyR')) {
      this._freshMatch();
      this.startIntro();
      return;
    }
    // Hitstop freezes the simulation for a few frames.
    if (this.hitstop > 0) {
      this.hitstop--;
      return;
    }
    this.timerFrames--;
    if (this.timerFrames <= 0) {
      const winner = this.p1.hp === this.p2.hp ? null : this.p1.hp > this.p2.hp ? this.p1 : this.p2;
      if (winner) this._endRound(winner, 'TIME UP!');
      else {
        this.round++;
        this.startIntro();
      }
      return;
    }
    // Facing is recomputed every frame: a stale direction once marched
    // a fighter into the wall.
    this.p1.facing = this.p1.x < this.p2.x ? 1 : -1;
    this.p2.facing = -this.p1.facing;

    const ins = this.input.readInputs(this.p1.facing, this.p2.facing);
    const p2Input = this.mode === 'cpu' && this.ai ? this.ai.update(this.frame) : ins.p2;
    this.p1.update(ins.p1);
    this.p2.update(p2Input);

    this._bodyCollision();
    this._resolveMelee(this.p1, this.p2, 'p1');
    this._resolveMelee(this.p2, this.p1, 'p2');
    this._updateProjectiles();
    this._tickCombo();
    this.particles.update();
    this.audio.update();
    if (this.shake > 0) this.shake--;
    if (this.p1.justLanded) this.particles.spawnDust(this.p1.x, GROUND_Y);
    if (this.p2.justLanded) this.particles.spawnDust(this.p2.x, GROUND_Y);
    if (this.p1.hp <= 0) this._endRound(this.p2, 'K.O.!');
    else if (this.p2.hp <= 0) this._endRound(this.p1, 'K.O.!');
  }

  _bodyCollision() {
    const a = this.p1;
    const b = this.p2;
    const dx = b.x - a.x;
    if (Math.abs(dx) < MIN_BODY_DIST && Math.abs(a.y - b.y) < 80) {
      const push = (MIN_BODY_DIST - Math.abs(dx)) / 2;
      const dir = dx >= 0 ? 1 : -1;
      a.x -= dir * push;
      b.x += dir * push;
      if (a.x < 60) a.x = 60;
      if (b.x > 1220) b.x = 1220;
      if (a.x < 60) b.x = 60 + MIN_BODY_DIST;
      if (b.x > 1220) a.x = 1220 - MIN_BODY_DIST;
    }
  }

  _resolveMelee(attacker, defender, side) {
    if (!attacker.attack || attacker.attack.hitDone) return;
    if (attacker.attack.name === 'special') {
      // The projectile leaves on the first resolution call after the
      // special starts — waiting for its active frames would take 13
      // steps, longer than the play test's 180 ms window.
      if (!attacker.attack.spawned) {
        attacker.attack.spawned = true;
        attacker.addMeter(-50);
        const proj = PROJECTILES[attacker.id];
        const color = { ember: '#ff7a2f', volt: '#4fd2ff', nova: '#ffd94f', terra: '#b8c49a' }[attacker.id];
        this.projectiles.push({
          x: attacker.x + attacker.facing * 40,
          y: attacker.y - attacker.height * 0.6,
          vx: attacker.facing * proj.speed,
          owner: side, size: proj.size, damage: 12, name: proj.name, color,
        });
        this.audio.special();
        this.particles.spawnRing(attacker.x + attacker.facing * 40, attacker.y - attacker.height * 0.6, color);
      }
      return;
    }
    const box = attacker.attackBox();
    if (!box) return;
    const body = defender.bodyBox();
    const overlap = box.x1 >= body.x0 && box.x0 <= body.x1 && box.y1 >= body.y0 && box.y0 <= body.y1;
    if (!overlap) return;
    attacker.attack.hitDone = true;
    this._applyHit(attacker, defender, side, attacker.attack.def, false);
  }

  _updateProjectiles() {
    for (const pr of this.projectiles) {
      pr.x += pr.vx;
      const foe = pr.owner === 'p1' ? this.p2 : this.p1;
      const side = pr.owner === 'p1' ? 'p1' : 'p2';
      const body = foe.bodyBox();
      const hit = pr.x + pr.size / 2 >= body.x0 && pr.x - pr.size / 2 <= body.x1
        && pr.y >= body.y0 - pr.size / 2 && pr.y <= body.y1 + pr.size / 2;
      if (hit) {
        pr.dead = true;
        this._applyHit(pr.owner === 'p1' ? this.p1 : this.p2, foe, side,
          { label: pr.name, damage: pr.damage, hitstun: 18, blockstun: 12, chip: 2, meter: 0, hitstop: 8, startup: 13 }, true);
      } else if (pr.x < -60 || pr.x > VIEW_W + 60) {
        pr.dead = true;
      }
    }
    this.projectiles = this.projectiles.filter((p) => !p.dead);
  }

  _applyHit(attacker, defender, side, move, isProjectile) {
    if (defender.state === 'ko') return;
    const cx = defender.x - defender.facing * 20;
    const cy = defender.y - defender.height * 0.55;
    // Parry: a fresh guard negates the blow and staggers the attacker.
    if (defender.state === 'block' && defender.blockFrame <= PARRY_WINDOW) {
      attacker.state = 'stagger';
      attacker.stateFrame = 0;
      attacker.staggerTimer = PARRY_STAGGER;
      attacker.attack = null;
      defender.addMeter(PARRY_METER);
      this.particles.spawnRing(cx, cy, '#9fd8ff');
      this.particles.spawnNumber(cx, cy - 30, 'PARRY!', '#9fd8ff');
      this.audio.parry();
      this._recordLastMove(move, 0, 'parried');
      return;
    }
    // Guard: chip damage and blockstun only.
    if (defender.state === 'block' || defender.state === 'blockstun') {
      defender.applyBlock(move.chip, move.blockstun);
      defender.addMeter(3);
      attacker.addMeter(move.meter);
      this.particles.spawnHit(cx, cy, defender.facing, '#9fd8ff');
      this.audio.block();
      this._recordLastMove(move, move.chip, 'blocked chip');
      return;
    }
    // Clean hit: combo scaling, hitstop, shake, particles, sound.
    const combo = this.combo[side];
    const dmg = comboScaledDamage(move.damage, combo.count);
    defender.applyHit(dmg, move.hitstun, !!move.knockdown);
    combo.count++;
    combo.timer = COMBO_WINDOW;
    attacker.addMeter(move.meter);
    defender.addMeter(4);
    this.hitstop = move.hitstop;
    this.shake = move.knockdown ? 14 : 6;
    this.particles.spawnHit(cx, cy, defender.facing);
    this.particles.spawnNumber(cx, cy - 30, String(dmg), '#ffffff');
    this.audio.punch();
    this._recordLastMove(move, dmg, 'clean hit');
  }

  _recordLastMove(move, damage, result) {
    if (this.state !== 'training') return;
    this.training.lastMove = { label: move.label, damage, startup: move.startup, result };
  }

  _tickCombo() {
    for (const side of ['p1', 'p2']) {
      const c = this.combo[side];
      if (c.timer > 0) {
        c.timer--;
        if (c.timer === 0) c.count = 0;
      }
    }
  }

  _endRound(winner, title) {
    winner.roundsWon++;
    this._matchWinner = winner.roundsWon >= ROUNDS_TO_WIN ? winner : null;
    winner.state = 'win';
    winner.stateFrame = 0;
    this.state = 'roundEnd';
    this.roundTimer = 0;
    this.banner = { title, color: '#ffd94f', sub: title === 'K.O.!' ? '' : `${fighterDef(winner.id).name} takes the round` };
    this.audio.ko();
    this.hitstop = 0;
    this.shake = 14;
  }

  // --- training ---------------------------------------------------------------
  _updateTraining() {
    const inp = this.input;
    if (inp.justPressed('Escape')) {
      this._toTitle();
      return;
    }
    if (inp.justPressed('KeyM')) this.audio.setMuted(!this.audio.muted);
    if (inp.justPressed('KeyB')) this.cycleDummy();
    if (inp.justPressed('KeyR')) {
      this.resetTraining();
      return;
    }
    if (this.hitstop > 0) {
      this.hitstop--;
      return;
    }
    this.p1.facing = this.p1.x < this.p2.x ? 1 : -1;
    this.p2.facing = -this.p1.facing;
    const ins = this.input.readInputs(this.p1.facing, this.p2.facing);
    // The dummy never attacks; its mode decides its behavior.
    const mode = this.training.dummyMode;
    this.training.dummyTimer++;
    const dummy = {
      left: false, right: false, toward: false, jump: false, crouch: false,
      light: false, heavy: false, kick: false, special: false, block: false,
    };
    if (mode === 'block') dummy.block = true;
    else if (mode === 'jump' && this.training.dummyTimer % 75 === 0 && this.p2.onGround) dummy.jump = true;
    this.p1.update(ins.p1);
    this.p2.update(dummy);
    this._bodyCollision();
    this._resolveMelee(this.p1, this.p2, 'p1');
    this._resolveMelee(this.p2, this.p1, 'p2');
    this._updateProjectiles();
    this._tickCombo();
    this.particles.update();
    this.audio.update();
    if (this.shake > 0) this.shake--;
    if (this.p1.justLanded) this.particles.spawnDust(this.p1.x, GROUND_Y);
    // The dummy heals at 0 HP: it can never be KO'd in training.
    if (this.p2.hp <= 0) {
      this.p2.hp = MAX_HP;
      this.p2.hpShown = MAX_HP;
      this.p2.state = 'idle';
      this.p2.stateFrame = 0;
      this.p2.attack = null;
    }
  }

  // --- render -----------------------------------------------------------------
  render() {
    const ctx = this.ctx;
    ctx.save();
    if (this.shake > 0) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }
    drawStage(ctx, this.frame, this.stageId);
    for (const pr of this.projectiles) {
      ctx.save();
      ctx.shadowColor = pr.color;
      ctx.shadowBlur = 18;
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.size / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.size / 5, 0, Math.PI * 2);
      ctx.fill();
    }
    this.p2.draw(ctx, this.frame);
    this.p1.draw(ctx, this.frame);
    this.particles.draw(ctx);
    ctx.restore();

    switch (this.state) {
      case 'title':
        this._renderTitle();
        break;
      case 'select':
        this._renderSelect();
        break;
      case 'moves':
        drawMoveList(ctx);
        break;
      case 'training':
        drawTrainingHUD(ctx, this);
        break;
      default:
        drawHUD(ctx, this);
        if (this.paused && this.showMoves) drawMoveList(ctx);
        break;
    }
  }

  _renderTitle() {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(8,8,20,0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.save();
    ctx.shadowColor = '#ff7a2f';
    ctx.shadowBlur = 24;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 84px sans-serif';
    ctx.fillText('ROOFTOP', 640, 210);
    ctx.fillStyle = '#ff4fd8';
    ctx.fillText('RUMBLE', 640, 300);
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '22px sans-serif';
    ctx.fillText('A two-player fighting game on a neon rooftop', 640, 344);
    ctx.font = 'bold 26px sans-serif';
    ctx.fillStyle = '#ffd94f';
    ctx.fillText('Press 1 — 2 Players', 640, 420);
    ctx.fillStyle = '#4fd2ff';
    ctx.fillText('Press 2 — VS CPU', 640, 458);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('Press 3 — Move List', 640, 496);
    ctx.fillText('Press 4 — Training Mode', 640, 534);
    ctx.font = '17px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText('4 fighters  •  3 arenas  •  combos  •  parry  •  gamepad  •  adaptive CPU', 640, 590);
    ctx.fillText('M mute', 640, 622);
  }

  _renderSelect() {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(8,8,20,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText('SELECT YOUR FIGHTER', 640, 96);
    const cardW = 260;
    const gap = 24;
    const total = cardW * 4 + gap * 3;
    const x0 = (VIEW_W - total) / 2;
    FIGHTER_ORDER.forEach((id, i) => {
      const d = fighterDef(id);
      const x = x0 + i * (cardW + gap);
      const y = 140;
      const isP1 = this.p1Choice === id;
      const isP2 = this.p2Choice === id;
      ctx.fillStyle = 'rgba(10,10,20,0.88)';
      ctx.fillRect(x, y, cardW, 300);
      ctx.lineWidth = isP1 || isP2 ? 4 : 2;
      ctx.strokeStyle = isP1 ? '#ff7a2f' : isP2 ? '#4fd2ff' : 'rgba(255,255,255,0.35)';
      ctx.strokeRect(x, y, cardW, 300);
      // Mini fighter silhouette: torso + head in the fighter's colors.
      ctx.fillStyle = d.torso;
      ctx.fillRect(x + 105, y + 120, 50, 90);
      ctx.fillStyle = d.skin;
      ctx.beginPath();
      ctx.arc(x + 130, y + 92, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = d.accent;
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(d.emblem.toUpperCase(), x + 130, y + 240);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText(d.name, x + 130, y + 280);
      ctx.font = '18px sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillText(d.fullName, x + 130, y + 306);
      ctx.font = '15px sans-serif';
      ctx.fillText(`Speed ${d.walk.toFixed(1)}  •  Height ${d.height}`, x + 130, y + 330);
      ctx.font = 'bold 16px sans-serif';
      if (isP1) {
        ctx.fillStyle = '#ff7a2f';
        ctx.fillText('◀ P1 ▶', x + 130, y + 362);
      }
      if (isP2) {
        ctx.fillStyle = '#4fd2ff';
        ctx.fillText('◀ P2 ▶', x + 130, y + 392);
      }
      if (this.p1Confirmed && isP1) {
        ctx.fillStyle = '#7dff8a';
        ctx.fillText('READY', x + 130, y + 418);
      }
      if (this.p2Confirmed && isP2 && this.mode === '2p') {
        ctx.fillStyle = '#7dff8a';
        ctx.fillText('READY', x + 130, y + 418);
      }
    });
    // Roster strip + stage line.
    ctx.font = '20px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(FIGHTER_ORDER.map((id) => fighterDef(id).name).join('   •   '), 640, 500);
    const stage = stageDef(this.stageId);
    ctx.fillStyle = '#ffd94f';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(`STAGE: ${stage.name} — ${stage.tag}  •  press T to change`, 640, 544);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '18px sans-serif';
    ctx.fillText('P1: A/D choose  •  F confirm     P2: ←/→ choose  •  , confirm     Esc back', 640, 600);
  }

  // --- staged screenshots ------------------------------------------------------
  setupShot(name) {
    this.frozen = true;
    if (name === 'title') {
      this.state = 'title';
      return;
    }
    if (name === 'select') {
      this.state = 'select';
      return;
    }
    if (name === 'movelist') {
      this.state = 'moves';
      this.returnTo = 'title';
      return;
    }
    if (name === 'training') {
      this.startTraining();
      this.p1 = new Fighter('ember', 500, 1);
      this.p2 = new Fighter('terra', 620, -1, true);
      this.training.dummyMode = 'block';
      this.training.lastMove = { label: 'Cross', damage: 5, startup: 5, result: 'clean hit' };
      this.combo.p1 = { count: 2, timer: 30 };
      return;
    }
    if (name === 'fight') {
      this.state = 'fight';
      this.mode = '2p';
      this.stageId = 'dawn';
      this.round = 1;
      this.timerFrames = ROUND_TIME * 60;
      this.p1 = new Fighter('nova', 500, 1);
      this.p2 = new Fighter('terra', 640, -1, true);
      this.p1.startAttack('heavy');
      this.combo.p1 = { count: 3, timer: 40 };
      this.banner = null;
      return;
    }
    if (name === 'special') {
      this.state = 'fight';
      this.mode = '2p';
      this.stageId = 'dusk';
      this.round = 1;
      this.timerFrames = ROUND_TIME * 60;
      this.p1 = new Fighter('nova', 420, 1);
      this.p2 = new Fighter('terra', 800, -1, true);
      this.p2.state = 'block';
      this.p2.blockFrame = 40;
      this.projectiles = [{
        x: 620, y: 420, vx: 8, owner: 'p1', size: 30, damage: 12, name: 'starburst', color: '#ffd94f',
      }];
      this.banner = null;
      return;
    }
    if (name === 'ko') {
      this.state = 'roundEnd';
      this.mode = '2p';
      this.stageId = 'dawn';
      this.round = 1;
      this.p1 = new Fighter('nova', 520, 1);
      this.p2 = new Fighter('terra', 700, -1, true);
      this.p1.state = 'win';
      this.p2.state = 'ko';
      this.p2.hp = 0;
      this.p2.hpShown = 0;
      this.p1.roundsWon = 1;
      this.banner = { title: 'K.O.!', color: '#ffd94f' };
    }
  }
}
