// game.js — the Game class: screens (title/select/intro/fight/roundEnd/
// matchEnd), rounds, timer, melee and projectile resolution, hitstop,
// screen shake, combo tracking, parry, and setupShot() staging for the
// four screenshots.

import { AiController } from './ai.js';
import {
  COMBO_WINDOW_FRAMES, DUMMY_CYCLE_KEY, DUMMY_JUMP_EVERY_FRAMES, DUMMY_MODES,
  FIGHTERS, FIGHTER_ORDER, GROUND_Y, INTRO_FRAMES,
  KO_HITSTOP, KO_PAUSE_FRAMES, KO_SHAKE, MAX_HP, MAX_METER, MOVE_LIST_KEYS,
  PARRY_METER_GAIN, ROUND_END_FRAMES, ROUND_TIME_SECONDS, ROUNDS_TO_WIN,
  STAGE_CYCLE_KEY, STAGE_MAX_X, STAGE_MIN_X, STAGE_ORDER, stageDef,
  TRAINING_KEY, VIEW_H, VIEW_W,
} from './config.js';
import { Fighter } from './fighter.js';
import { drawHUD, drawMoveList, drawTrainingHUD } from './hud.js';
import { comboScaledDamage, PROJECTILES } from './moves.js';
import { Particles } from './particles.js';
import { drawStage } from './stage.js';

const FIGHT_STATES = ['intro', 'fight', 'roundEnd', 'matchEnd'];

export class Game {
  constructor(canvas, input, audio) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.input = input;
    this.audio = audio;
    this.particles = new Particles();
    this.p1 = new Fighter('ember', 1, false);
    this.p2 = new Fighter('volt', 2, false);
    this.ai = new AiController(this.p2, this.p1);
    this.state = 'title';
    this.mode = '2p';
    this.round = 1;
    this.timerFrames = ROUND_TIME_SECONDS * 60;
    this.banner = null;
    this.projectiles = [];
    this.hitstop = 0;
    this.shake = 0;
    this.frame = 0;
    this.paused = false;
    this.stageId = 'dusk';
    this.showMoves = false;
    this._freshMatch = true;
    this.introFrame = 0;
    this.roundEndFrame = 0;
    this.koPending = false;
    this.koTimer = 0;
    this.roundWinner = null;
    this.matchOver = false;
    this.p1Choice = 'ember';
    this.p2Choice = 'volt';
    this.p1Confirmed = false;
    this.p2Confirmed = false;
    this.combo = { p1: { count: 0, timer: 0 }, p2: { count: 0, timer: 0 } };
    this._savedWins1 = 0;
    this._savedWins2 = 0;
    // Training mode: the dummy never attacks; its behaviour is one of
    // 'still' | 'block' | 'jump'. lastMove shows the last landed blow
    // with its damage and startup frames.
    this.training = { dummyMode: 'still', jumpTimer: 0, lastMove: null };
  }

  // --- flow ---------------------------------------------------------------

  toTitle() {
    this.state = 'title';
    this.banner = null;
    this.projectiles = [];
    this.paused = false;
    this.showMoves = false;
    this.koPending = false;
    this.training = { dummyMode: 'still', jumpTimer: 0, lastMove: null };
    this.p1.roundsWon = 0;
    this.p2.roundsWon = 0;
    this.round = 1;
    this.audio.stopMusic();
  }

  startSelect(mode) {
    this.mode = mode;
    this.state = 'select';
    this._freshMatch = true;
    this.banner = null;
    this.p1Choice = 'ember';
    this.p2Choice = 'volt';
    this.p1Confirmed = false;
    this.p2Confirmed = mode === 'cpu';
    if (mode === 'cpu') {
      // The CPU picks a random fighter from the whole roster.
      this.p2Choice = FIGHTER_ORDER[Math.floor(Math.random() * FIGHTER_ORDER.length)];
    }
    this.audio.uiClick();
  }

  startIntro() {
    this.p1 = new Fighter(this.p1Choice, 1, this.p1Choice === this.p2Choice);
    this.p2 = new Fighter(this.p2Choice, 2, this.p1Choice === this.p2Choice);
    // Keep the running score across rounds.
    this.p1.roundsWon = this._savedWins1;
    this.p2.roundsWon = this._savedWins2;
    this.p1.reset(440, 1);
    this.p2.reset(840, -1);
    // A new round of the same match keeps the CPU's habit memory; a fresh
    // match (rematch / new select) starts the CPU from scratch.
    const prevAdapt = !this._freshMatch && this.ai ? this.ai.adapt : null;
    this.ai = new AiController(this.p2, this.p1);
    if (prevAdapt) this.ai.adoptAdapt(prevAdapt);
    this._freshMatch = false;
    this.projectiles = [];
    this.hitstop = 0;
    this.shake = 0;
    this.koPending = false;
    this.roundWinner = null;
    this.matchOver = false;
    this.combo = { p1: { count: 0, timer: 0 }, p2: { count: 0, timer: 0 } };
    this.timerFrames = ROUND_TIME_SECONDS * 60;
    this.state = 'intro';
    this.introFrame = 0;
    this.banner = { title: `ROUND ${this.round}`, sub: `${this.p1.name}  VS  ${this.p2.name}`, t: 0, hold: 150, color: '#ffffff', glow: '#37c8ff' };
    this.audio.bell();
  }

  /** Begin a fresh match from the current select choices. */
  rematch() {
    this._freshMatch = true;
    this._savedWins1 = 0;
    this._savedWins2 = 0;
    this.p1.roundsWon = 0;
    this.p2.roundsWon = 0;
    this.round = 1;
    this.paused = false;
    this.startIntro();
  }

  // --- training mode ------------------------------------------------------
  // A practice room: player 1 fights a dummy that never attacks. No
  // timer, no rounds, no KO — the dummy's health is restored the moment
  // it would hit zero, so combos can be drilled forever.

  /** Enter training from the title screen, with the select-screen picks. */
  startTraining() {
    this.mode = 'training';
    this.p1 = new Fighter(this.p1Choice, 1, false);
    this.p2 = new Fighter(this.p2Choice, 2, this.p1Choice === this.p2Choice);
    this.p1.reset(440, 1);
    this.p2.reset(840, -1);
    this.projectiles = [];
    this.hitstop = 0;
    this.shake = 0;
    this.koPending = false;
    this.roundWinner = null;
    this.matchOver = false;
    this.combo = { p1: { count: 0, timer: 0 }, p2: { count: 0, timer: 0 } };
    this.timerFrames = ROUND_TIME_SECONDS * 60;
    this.banner = null;
    this.paused = false;
    this.showMoves = false;
    this.training = { dummyMode: 'still', jumpTimer: 0, lastMove: null };
    this.state = 'training';
    this.audio.uiClick();
  }

  /** Back to the starting positions, full health, fresh combo and meter. */
  resetTraining() {
    this.p1.reset(440, 1);
    this.p2.reset(840, -1);
    this.projectiles = [];
    this.particles = new Particles();
    this.combo = { p1: { count: 0, timer: 0 }, p2: { count: 0, timer: 0 } };
    this.training.lastMove = null;
    this.audio.uiClick();
  }

  /** Cycle the dummy: still -> block -> jump -> still. */
  cycleDummy() {
    const i = DUMMY_MODES.indexOf(this.training.dummyMode);
    this.training.dummyMode = DUMMY_MODES[(i + 1) % DUMMY_MODES.length];
    this.training.jumpTimer = 0;
    this.audio.uiClick();
  }

  /** The dummy's input for this step, shaped like a player's row. It
   * never attacks: it stands, guards, or hops in place. */
  _dummyInput() {
    const input = {
      left: false, right: false, up: false, down: false,
      forward: false, back: false, block: false,
      light: false, heavy: false, kick: false, special: false,
    };
    if (this.training.dummyMode === 'block') {
      input.block = true;
      input.back = true;
    } else if (this.training.dummyMode === 'jump') {
      if (this.training.jumpTimer > 0) this.training.jumpTimer--;
      if (this.p2.onGround && this.training.jumpTimer === 0) {
        input.up = true;
        this.training.jumpTimer = DUMMY_JUMP_EVERY_FRAMES;
      }
    }
    return input;
  }

  _updateTraining() {
    if (this.hitstop > 0) {
      this.hitstop--;
      return;
    }
    // Combo timers tick down; an expired combo is forgotten.
    for (const key of ['p1', 'p2']) {
      const c = this.combo[key];
      if (c.timer > 0) {
        c.timer--;
        if (c.timer === 0) c.count = 0;
      }
    }

    // Face each other (only while neutral — never mid-attack).
    if (this.p1.isNeutral) this.p1.facing = this.p2.x >= this.p1.x ? 1 : -1;
    if (this.p2.isNeutral) this.p2.facing = this.p1.x >= this.p2.x ? 1 : -1;

    const [in1] = this.input.readInputs(this.p1.facing, this.p2.facing);
    const dummyIn = this._dummyInput();

    this.p1.update(in1, this.p2, this);
    this.p2.update(dummyIn, this.p1, this);

    this._resolveBodyCollision();
    this._resolveMelee(this.p1, this.p2);
    this._resolveMelee(this.p2, this.p1);
    this._updateProjectiles();
    this.particles.update();
    this._drainGhosts();

    // The dummy cannot be KO'd: restore it the moment its health runs
    // out, so practice never stops. Same guard for player 1, just in case.
    for (const f of [this.p1, this.p2]) {
      if (f.hp <= 0) {
        f.reset(f === this.p1 ? 440 : 840, f === this.p1 ? 1 : -1);
        this.combo = { p1: { count: 0, timer: 0 }, p2: { count: 0, timer: 0 } };
      }
    }
  }

  _saveWins() {
    this._savedWins1 = this.p1.roundsWon;
    this._savedWins2 = this.p2.roundsWon;
  }

  // --- per-step update ------------------------------------------------------

  update() {
    this.frame++;
    if (this.banner) this.banner.t++;

    // Mute works everywhere.
    if (this.input.menuPressed('KeyM')) {
      this.audio.setMuted(!this.audio.muted);
    }

    // Pause only mid-fight. While paused, H (or 3) opens the move list
    // over the frozen fight; the simulation stays stopped either way.
    if (this.state === 'fight' && this.input.menuPressed('KeyP')) {
      this.paused = !this.paused;
      if (!this.paused) this.showMoves = false;
    }
    if (this.paused) {
      if (MOVE_LIST_KEYS.some((k) => this.input.menuPressed(k))) this.showMoves = !this.showMoves;
      return;
    }

    // Rematch from any fight screen.
    if (['fight', 'roundEnd', 'matchEnd'].includes(this.state) && this.input.menuPressed('KeyR')) {
      this.rematch();
      return;
    }
    // Escape always goes back to the title.
    if (this.state !== 'title' && this.input.menuPressed('Escape')) {
      this.toTitle();
      return;
    }

    switch (this.state) {
      case 'title':
        if (this.input.menuPressed('Digit1') || this.input.padConfirm(0)) this.startSelect('2p');
        else if (this.input.menuPressed('Digit2') || this.input.padConfirm(1)) this.startSelect('cpu');
        else if (this.input.menuPressed(TRAINING_KEY)) this.startTraining();
        else if (MOVE_LIST_KEYS.some((k) => this.input.menuPressed(k))) {
          this.state = 'moves';
          this.audio.uiClick();
        }
        break;
      case 'moves':
        // Any of the move-list keys or Enter closes it; Escape is handled
        // above (any non-title state goes back to the title).
        if (
          MOVE_LIST_KEYS.some((k) => this.input.menuPressed(k)) ||
          this.input.menuPressed('Enter')
        ) {
          this.toTitle();
        }
        break;
      case 'select':
        this._updateSelect();
        break;
      case 'intro':
        this.introFrame++;
        if (this.introFrame === 120) {
          this.banner = { title: 'FIGHT!', t: 0, hold: 60, color: '#ffd166', glow: '#ff2e88' };
          this.audio.bell();
        }
        if (this.introFrame >= INTRO_FRAMES) {
          this.state = 'fight';
          this.banner = null;
        }
        break;
      case 'fight':
        this._updateFight();
        break;
      case 'training':
        // R resets the positions, B cycles the dummy's behaviour.
        if (this.input.menuPressed('KeyR')) this.resetTraining();
        else if (this.input.menuPressed(DUMMY_CYCLE_KEY)) this.cycleDummy();
        this._updateTraining();
        break;
      case 'roundEnd':
        this.roundEndFrame++;
        this._drainGhosts();
        this.particles.update();
        if (this.roundEndFrame >= ROUND_END_FRAMES) {
          if (this.matchOver) {
            this.state = 'matchEnd';
            const winner = this.roundWinner;
            this.banner = {
              title: `${winner.name} WINS`,
              sub: this.mode === 'cpu' && winner === this.p2 ? 'The CPU takes the rooftop' : 'Champion of the rooftop',
              t: 0, hold: 99999, color: '#ffd166', glow: '#ff2e88',
            };
          } else {
            this.round++;
            this._saveWins();
            this.startIntro();
          }
        }
        break;
      case 'matchEnd':
        this.particles.update();
        break;
      default:
        break;
    }
    this.shake = Math.max(0, this.shake - 0.6);
  }

  _updateSelect() {
    // T (or Back on a gamepad) cycles the arena; the background behind
    // the cards changes at once, so the choice is visible immediately.
    if (this.input.menuPressed(STAGE_CYCLE_KEY) || this.input.padStageCycle(0) || this.input.padStageCycle(1)) {
      const i = STAGE_ORDER.indexOf(this.stageId);
      this.stageId = STAGE_ORDER[(i + 1) % STAGE_ORDER.length];
      this.audio.uiClick();
    }
    const cycle = (current, dir) => {
      const i = FIGHTER_ORDER.indexOf(current);
      const next = (i + dir + FIGHTER_ORDER.length) % FIGHTER_ORDER.length;
      return FIGHTER_ORDER[next];
    };
    if (!this.p1Confirmed) {
      const dir = this.input.padMenuDir(0);
      if (this.input.menuPressed('KeyA') || dir < 0) {
        this.p1Choice = cycle(this.p1Choice, -1);
        this.audio.uiClick();
      } else if (this.input.menuPressed('KeyD') || dir > 0) {
        this.p1Choice = cycle(this.p1Choice, 1);
        this.audio.uiClick();
      }
      if (this.input.menuPressed('KeyF') || this.input.padConfirm(0)) {
        this.p1Confirmed = true;
        this.audio.uiClick();
      }
    }
    if (this.mode === '2p' && !this.p2Confirmed) {
      const dir = this.input.padMenuDir(1);
      if (this.input.menuPressed('ArrowLeft') || dir < 0) {
        this.p2Choice = cycle(this.p2Choice, -1);
        this.audio.uiClick();
      } else if (this.input.menuPressed('ArrowRight') || dir > 0) {
        this.p2Choice = cycle(this.p2Choice, 1);
        this.audio.uiClick();
      }
      if (this.input.menuPressed('Comma') || this.input.padConfirm(1)) {
        this.p2Confirmed = true;
        this.audio.uiClick();
      }
    }
    if (this.p1Confirmed && this.p2Confirmed) {
      this._savedWins1 = 0;
      this._savedWins2 = 0;
      this.round = 1;
      this.startIntro();
    }
  }

  _updateFight() {
    // Hitstop freezes the whole scene for a beat.
    if (this.hitstop > 0) {
      this.hitstop--;
      return;
    }
    // A KO hangs for a moment, then the round ends.
    if (this.koPending) {
      this.koTimer--;
      this.particles.update();
      if (this.koTimer <= 0) this._finishRound();
      return;
    }

    this.timerFrames--;
    if (this.timerFrames <= 0) {
      this._endByTimeout();
      return;
    }

    // Combo timers tick down; an expired combo is forgotten.
    for (const key of ['p1', 'p2']) {
      const c = this.combo[key];
      if (c.timer > 0) {
        c.timer--;
        if (c.timer === 0) c.count = 0;
      }
    }

    // Face each other (only while neutral — never mid-attack).
    if (this.p1.isNeutral) this.p1.facing = this.p2.x >= this.p1.x ? 1 : -1;
    if (this.p2.isNeutral) this.p2.facing = this.p1.x >= this.p2.x ? 1 : -1;

    const [in1, in2raw] = this.input.readInputs(this.p1.facing, this.p2.facing);
    const in2 = this.mode === 'cpu' ? this.ai.update(this.frame) : in2raw;

    this.p1.update(in1, this.p2, this);
    this.p2.update(in2, this.p1, this);

    this._resolveBodyCollision();
    this._resolveMelee(this.p1, this.p2);
    this._resolveMelee(this.p2, this.p1);
    this._updateProjectiles();
    this.particles.update();
    this._drainGhosts();
  }

  _drainGhosts() {
    for (const f of [this.p1, this.p2]) {
      if (f.hpShown > f.hp) f.hpShown = Math.max(f.hp, f.hpShown - 0.8);
    }
  }

  _resolveBodyCollision() {
    const a = this.p1;
    const b = this.p2;
    const minDist = a.halfWidth + b.halfWidth;
    const dx = b.x - a.x;
    if (Math.abs(dx) >= minDist) return;
    const overlap = minDist - Math.abs(dx);
    const dir = dx >= 0 ? 1 : -1;
    // Split the push, but never shove a fighter off the stage.
    let pushA = overlap / 2;
    let pushB = overlap / 2;
    if (a.x - pushA < STAGE_MIN_X) {
      pushB += pushA - (a.x - STAGE_MIN_X);
      pushA = a.x - STAGE_MIN_X;
    }
    if (b.x + pushB > STAGE_MAX_X) {
      pushA += b.x + pushB - STAGE_MAX_X;
      pushB = STAGE_MAX_X - b.x;
    }
    a.x = Math.max(STAGE_MIN_X, a.x - pushA * dir);
    b.x = Math.min(STAGE_MAX_X, b.x + pushB * dir);
  }

  _resolveMelee(attacker, defender) {
    if (attacker.attackHitDone) return;
    if (defender.state === 'ko' || defender.state === 'down') return;
    const box = attacker.attackBox();
    if (!box) return;
    const body = defender.bodyBox();
    const overlaps =
      box.x0 < body.x1 && box.x1 > body.x0 && box.y0 < body.y1 && box.y1 > body.y0;
    if (!overlaps) return;
    attacker.attackHitDone = true;
    const contactX = Math.max(box.x0, Math.min(box.x1, defender.x));
    const contactY = defender.y - defender.height * 0.6;
    this._applyHit(attacker, defender, attacker.attack, contactX, contactY);
  }

  _applyHit(attacker, defender, move, x, y) {
    // Combo damage scaling: later hits in a combo deal less damage.
    const comboKey = attacker === this.p1 ? 'p1' : 'p2';
    const defKey = defender === this.p1 ? 'p1' : 'p2';
    const combo = this.combo[comboKey];
    const scaledDamage = comboScaledDamage(move, combo.count);
    const scaledMove = { ...move, damage: scaledDamage };
    const result = defender.takeHit(scaledMove, attacker, this);
    if (result === 'ignored') return;

    // Training mode: remember the last landed blow (hit, blocked or
    // parried) with its damage and startup frames, for the on-screen panel.
    if (this.state === 'training' && attacker === this.p1) {
      this.training.lastMove = {
        label: move.label,
        damage: result === 'blocked' ? move.chip : scaledDamage,
        startup: move.startup,
        result,
      };
    }

    if (result === 'parried') {
      // The blow is turned aside: attacker staggers, defender gains meter.
      this.hitstop = 6;
      this.shake = 4;
      this.combo[comboKey] = { count: 0, timer: 0 };
      this.particles.spawnHit(x, y, '#8ef1ff', 12);
      this.particles.spawnRing(x, y, '#8ef1ff');
      this.particles.spawnFloat(x, y - 30, 'PARRY!', '#8ef1ff');
      this.audio.parry();
      return;
    }
    if (result === 'blocked') {
      this.hitstop = Math.max(2, Math.floor(move.hitstop / 2));
      this.shake = 3;
      this.particles.spawnHit(x, y, '#9be7ff', 7);
      this.particles.spawnFloat(x, y - 24, String(move.chip), '#9be7ff');
      this.audio.block();
      return;
    }
    // Clean hit: grow the attacker's combo, break the defender's.
    if (combo.timer > 0) combo.count += 1;
    else combo.count = 1;
    combo.timer = COMBO_WINDOW_FRAMES;
    this.combo[defKey] = { count: 0, timer: 0 };
    const ko = defender.state === 'ko';
    this.hitstop = ko ? KO_HITSTOP : move.hitstop;
    this.shake = ko ? KO_SHAKE : 6;
    this.particles.spawnHit(x, y, '#ffd166', ko ? 22 : 13);
    this.particles.spawnRing(x, y, '#ff7b24');
    this.particles.spawnFloat(x, y - 24, `-${scaledDamage}`, '#ffd166');
    if (combo.count >= 3) {
      this.particles.spawnFloat(x, y - 56, `${combo.count} HITS!`, '#ffd166');
    }
    this.audio.punch();
  }

  _updateProjectiles() {
    // Move and collide with fighters.
    for (const p of this.projectiles) {
      p.x += p.vx;
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 8) p.trail.shift();
      const foe = p.owner === this.p1 ? this.p2 : this.p1;
      if (foe.state !== 'ko' && foe.state !== 'down') {
        const body = foe.bodyBox();
        const r = p.size / 2;
        if (p.x + r > body.x0 && p.x - r < body.x1 && p.y > body.y0 && p.y < body.y1) {
          p.dead = true;
          this._applyHit(p.owner, foe, p.move, p.x, p.y);
        }
      }
      if (p.x < -40 || p.x > VIEW_W + 40) p.dead = true;
    }
    // Opposing projectiles cancel each other out.
    for (let i = 0; i < this.projectiles.length; i++) {
      for (let j = i + 1; j < this.projectiles.length; j++) {
        const a = this.projectiles[i];
        const b = this.projectiles[j];
        if (a.owner === b.owner || a.dead || b.dead) continue;
        if (Math.abs(a.x - b.x) < (a.size + b.size) / 2 && Math.abs(a.y - b.y) < 34) {
          a.dead = true;
          b.dead = true;
          this.particles.spawnHit((a.x + b.x) / 2, (a.y + b.y) / 2, '#ffffff', 14);
          this.particles.spawnRing((a.x + b.x) / 2, (a.y + b.y) / 2, '#ffffff');
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => !p.dead);
  }

  spawnProjectile(fighter) {
    const spec = PROJECTILES[fighter.id];
    const move = fighter.moves.special;
    this.projectiles.push({
      x: fighter.x + fighter.facing * (fighter.halfWidth + 14),
      y: fighter.y - fighter.height * 0.8,
      vx: fighter.facing * spec.speed,
      owner: fighter,
      move,
      size: spec.size,
      color: spec.color,
      glow: spec.glow,
      trail: [],
      dead: false,
    });
    this.particles.spawnRing(fighter.x + fighter.facing * 40, fighter.y - fighter.height * 0.8, spec.glow);
  }

  /** Called by a fighter the moment its HP hits zero. */
  onKO(loser, winner) {
    if (this.state !== 'fight' || this.koPending) return;
    this.koPending = true;
    this.koTimer = KO_PAUSE_FRAMES;
    this.hitstop = KO_HITSTOP;
    this.shake = KO_SHAKE;
    this.roundWinner = winner;
    this.banner = { title: 'K.O.!', sub: '', t: 0, hold: 99999, color: '#ffd166', glow: '#ff2e88' };
    winner.state = 'win';
    this.audio.ko();
    this.particles.spawnRing(loser.x, loser.y - 40, '#ffd166');
    this.particles.spawnHit(loser.x, loser.y - 60, '#ffd166', 20);
  }

  _endByTimeout() {
    const winner = this.p1.hp === this.p2.hp ? null : this.p1.hp > this.p2.hp ? this.p1 : this.p2;
    this.roundWinner = winner;
    this.koPending = true;
    this.koTimer = KO_PAUSE_FRAMES;
    if (winner) winner.state = 'win';
    this.banner = {
      title: 'TIME UP',
      sub: winner ? `${winner.name} takes the round` : 'Dead even — replay the round',
      t: 0, hold: 99999, color: '#ffffff', glow: '#37c8ff',
    };
    this.audio.bell();
  }

  _finishRound() {
    this.koPending = false;
    if (this.roundWinner) {
      this.roundWinner.roundsWon++;
      this._saveWins();
      if (this.roundWinner.roundsWon >= ROUNDS_TO_WIN) this.matchOver = true;
    }
    this.state = 'roundEnd';
    this.roundEndFrame = 0;
  }

  // --- staged screenshots ---------------------------------------------------

  setupShot(name) {
    this.frame = 120;
    this.stageId = 'dusk';
    this.projectiles = [];
    this.particles = new Particles();
    this.banner = null;
    this.paused = false;
    this._savedWins1 = 0;
    this._savedWins2 = 0;
    if (name === 'title') {
      this.toTitle();
      return;
    }
    if (name === 'select') {
      this.startSelect('2p');
      this.p1Confirmed = true;
      return;
    }
    if (name === 'fight') {
      // Nova vs Terra mid-fight on the NEW dawn stage, a 3-hit combo
      // in progress — the cover shot shows the third arena.
      this.mode = '2p';
      this.state = 'fight';
      this.stageId = 'dawn';
      this.round = 1;
      this.timerFrames = 47 * 60;
      this.p1 = new Fighter('nova', 1, false);
      this.p2 = new Fighter('terra', 2, false);
      this.p1.reset(520, 1);
      this.p2.reset(720, -1);
      this.p2.hp = 78;
      this.p2.hpShown = 78;
      this.p1.meter = 62;
      this.combo = { p1: { count: 3, timer: 40 }, p2: { count: 0, timer: 0 } };
      this.p1.startAttack('heavy');
      this.p1.attackFrame = this.p1.moves.heavy.startup;
      this.p2.state = 'block';
      this.particles.spawnHit(660, 460, '#ffd166', 12);
      this.particles.spawnRing(660, 460, '#ff7b24');
      return;
    }
    if (name === 'special') {
      // Nova's starburst special racing at a blocking Terra.
      this.mode = '2p';
      this.state = 'fight';
      this.round = 2;
      this.timerFrames = 33 * 60;
      this.p1 = new Fighter('nova', 1, false);
      this.p2 = new Fighter('terra', 2, false);
      this.p1.reset(460, 1);
      this.p2.reset(830, -1);
      this.p1.meter = 50;
      this.p1.state = 'attack';
      this.p1.attack = this.p1.moves.special;
      this.p1.attackFrame = this.p1.moves.special.startup + this.p1.moves.special.active;
      this.spawnProjectile(this.p1);
      this.projectiles[0].x = 690;
      this.projectiles[0].trail = [
        { x: 600, y: 470 }, { x: 630, y: 470 }, { x: 660, y: 470 },
      ];
      // Make the starburst pop: a shockwave ring and sparks around it.
      this.particles.spawnRing(690, 470, '#ff5da2');
      this.particles.spawnHit(690, 470, '#ffd166', 10);
      this.p2.state = 'block';
      return;
    }
    if (name === 'ko') {
      // Nova takes the round; Terra lies KO'd on the rooftop.
      this.mode = '2p';
      this.state = 'roundEnd';
      this.round = 2;
      this.timerFrames = 12 * 60;
      this.p1 = new Fighter('nova', 1, false);
      this.p2 = new Fighter('terra', 2, false);
      this.p1.reset(560, 1);
      this.p2.reset(760, -1);
      this.p1.roundsWon = 1;
      this.p1.state = 'win';
      this.p2.hp = 0;
      this.p2.hpShown = 0;
      this.p2.state = 'ko';
      this.banner = { title: 'K.O.!', sub: '', t: 6, hold: 99999, color: '#ffd166', glow: '#ff2e88' };
      this.particles.spawnRing(760, 520, '#ffd166');
      this.particles.spawnHit(760, 500, '#ffd166', 16);
      return;
    }
    if (name === 'movelist') {
      // The in-game move list, staged over Nova vs Terra on the dusk stage.
      this.mode = '2p';
      this.state = 'moves';
      this.p1 = new Fighter('nova', 1, false);
      this.p2 = new Fighter('terra', 2, false);
      this.p1.reset(520, 1);
      this.p2.reset(720, -1);
      return;
    }
    if (name === 'training') {
      // Training mode, staged: Nova mid-heavy on a blocking Terra dummy,
      // a 2-hit combo in progress and the last-move panel filled in.
      this.mode = 'training';
      this.state = 'training';
      this.stageId = 'dusk';
      this.p1 = new Fighter('nova', 1, false);
      this.p2 = new Fighter('terra', 2, false);
      this.p1.reset(520, 1);
      this.p2.reset(720, -1);
      this.p1.meter = 62;
      this.p2.hp = 78;
      this.p2.hpShown = 78;
      this.combo = { p1: { count: 2, timer: 40 }, p2: { count: 0, timer: 0 } };
      this.training = {
        dummyMode: 'block',
        jumpTimer: 0,
        lastMove: { label: 'Cross', damage: 5, startup: 3, result: 'hit' },
      };
      this.p1.startAttack('heavy');
      this.p1.attackFrame = this.p1.moves.heavy.startup;
      this.p2.state = 'block';
      return;
    }
    this.toTitle();
  }

  // --- rendering ------------------------------------------------------------

  render() {
    const ctx = this.ctx;
    ctx.save();
    if (this.shake > 0.5) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }
    drawStage(ctx, this.frame, this.stageId);
    if (this.state === 'title') {
      this._renderTitle(ctx);
      ctx.restore();
      return;
    }
    if (this.state === 'select') {
      this._renderSelect(ctx);
      ctx.restore();
      return;
    }
    if (this.state === 'moves') {
      drawMoveList(ctx, this);
      ctx.restore();
      return;
    }
    // Projectiles (with motion trails).
    for (const p of this.projectiles) {
      for (let i = 0; i < p.trail.length; i++) {
        const t = p.trail[i];
        const a = (i / p.trail.length) * 0.4;
        ctx.fillStyle = p.color;
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.arc(t.x, t.y, (p.size / 2) * (0.4 + 0.6 * (i / p.trail.length)), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.shadowColor = p.glow;
      ctx.shadowBlur = 22;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size / 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    this.p2.draw(ctx, this.frame);
    this.p1.draw(ctx, this.frame);
    this.particles.draw(ctx);
    if (FIGHT_STATES.includes(this.state)) drawHUD(ctx, this);
    if (this.state === 'training') drawTrainingHUD(ctx, this);
    if (this.paused) {
      if (this.showMoves) {
        drawMoveList(ctx, this);
      } else {
        ctx.fillStyle = 'rgba(8, 6, 18, 0.65)';
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 64px system-ui, sans-serif';
        ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
        ctx.font = '700 22px system-ui, sans-serif';
        ctx.fillText('Press P to resume  •  H for move list', VIEW_W / 2, VIEW_H / 2 + 48);
      }
    }
    ctx.restore();
  }

  _renderTitle(ctx) {
    ctx.fillStyle = 'rgba(10, 6, 24, 0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.shadowColor = '#ff2e88';
    ctx.shadowBlur = 34;
    ctx.fillStyle = '#ffd7ec';
    ctx.font = '900 96px system-ui, sans-serif';
    ctx.fillText('ROOFTOP', VIEW_W / 2, 250);
    ctx.shadowColor = '#37c8ff';
    ctx.fillStyle = '#d9f6ff';
    ctx.fillText('RUMBLE', VIEW_W / 2, 350);
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillText('A two-player rooftop fighting game', VIEW_W / 2, 408);
    const blink = Math.floor(this.frame / 30) % 2 === 0;
    if (blink || this._shotFrozen) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 30px system-ui, sans-serif';
      ctx.fillText('Press  1  —  2 Players', VIEW_W / 2, 472);
      ctx.fillText('Press  2  —  VS CPU', VIEW_W / 2, 512);
      ctx.fillText('Press  3  —  Move List', VIEW_W / 2, 552);
      ctx.fillText('Press  4  —  Training', VIEW_W / 2, 588);
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText('Best of 3 rounds  •  60 seconds  •  First to 2 round wins takes the rooftop', VIEW_W / 2, 612);
    ctx.fillText('P pause   •   M mute   •   R rematch   •   Esc menu   •   T stage (select)', VIEW_W / 2, 644);
  }

  _renderSelect(ctx) {
    ctx.fillStyle = 'rgba(10, 6, 24, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 52px system-ui, sans-serif';
    ctx.fillText('CHOOSE YOUR FIGHTER', VIEW_W / 2, 104);
    this._renderFighterCard(ctx, 300, 160, this.p1Choice, 'PLAYER 1', 'A / D to change — F to confirm', this.p1Confirmed);
    this._renderFighterCard(ctx, 980, 160, this.p2Choice, this.mode === 'cpu' ? 'CPU' : 'PLAYER 2', this.mode === 'cpu' ? 'CPU picks at random' : '← / → to change — , to confirm', this.p2Confirmed);
    this._renderRosterStrip(ctx);
    const stage = stageDef(this.stageId);
    ctx.fillStyle = '#8ef1ff';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText(`STAGE: ${stage.name} — ${stage.blurb}  •  press T to change`, VIEW_W / 2, 660);
    ctx.fillStyle = '#ffd166';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText('MIRROR MATCHES ALLOWED — SAME FIGHTER, ALT COLORS', VIEW_W / 2, 690);
  }

  _renderFighterCard(ctx, cx, topY, fighterId, tag, hint, confirmed) {
    const def = FIGHTERS[fighterId];
    const stats = [
      ['SPEED', def.stats.speed],
      ['POWER', def.stats.power],
      ['REACH', def.stats.reach],
    ];
    ctx.save();
    ctx.translate(cx, topY);
    ctx.fillStyle = confirmed ? 'rgba(20, 60, 30, 0.85)' : 'rgba(16, 10, 32, 0.85)';
    ctx.strokeStyle = confirmed ? '#7dff9b' : def.body;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(-190, 0, 380, 340, 18);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = def.trim;
    ctx.font = '900 54px system-ui, sans-serif';
    ctx.fillText(def.name, 0, 72);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText(def.fullName, 0, 108);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText(def.blurb, 0, 140);
    // Mini stat bars.
    let y = 176;
    for (const [label, frac] of stats) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 15px system-ui, sans-serif';
      ctx.fillText(label, -150, y);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(-70, y - 11, 220, 11);
      ctx.fillStyle = def.trim;
      ctx.fillRect(-70, y - 11, 220 * frac, 11);
      y += 30;
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = confirmed ? '#7dff9b' : '#ffd166';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText(confirmed ? '✓ READY' : tag, 0, 292);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText(hint, 0, 320);
    ctx.restore();
  }

  /** A strip of all four fighters under the cards, with picks highlighted. */
  _renderRosterStrip(ctx) {
    const tileW = 120;
    const tileH = 96;
    const gap = 16;
    const totalW = FIGHTER_ORDER.length * tileW + (FIGHTER_ORDER.length - 1) * gap;
    let x = (VIEW_W - totalW) / 2;
    const y = 528;
    ctx.textAlign = 'center';
    for (const id of FIGHTER_ORDER) {
      const def = FIGHTERS[id];
      const pickedBy = [];
      if (this.p1Choice === id) pickedBy.push('P1');
      if (this.p2Choice === id) pickedBy.push('P2');
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = 'rgba(16, 10, 32, 0.85)';
      ctx.strokeStyle = pickedBy.length ? '#ffd166' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = pickedBy.length ? 3 : 2;
      ctx.beginPath();
      ctx.roundRect(0, 0, tileW, tileH, 12);
      ctx.fill();
      ctx.stroke();
      // Emblem tile in the fighter's colors.
      ctx.fillStyle = def.body;
      ctx.beginPath();
      ctx.arc(tileW / 2, 34, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 30px system-ui, sans-serif';
      ctx.fillText(def.name[0], tileW / 2, 45);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 17px system-ui, sans-serif';
      ctx.fillText(def.name, tileW / 2, 76);
      if (pickedBy.length) {
        ctx.fillStyle = '#ffd166';
        ctx.font = '800 13px system-ui, sans-serif';
        ctx.fillText(pickedBy.join(' + '), tileW / 2, 92);
      }
      ctx.restore();
      x += tileW + gap;
    }
  }
}
