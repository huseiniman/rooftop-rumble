// moves.js — frame data for every attack, plus per-fighter tuning.
// Times are in frames at 60 steps/s. Range is measured in pixels from the
// attacker's front edge. Meter is gained by the attacker on a hit.
//
// Combo chain: pressing light again during the recovery of a light attack
// chains into light2, and once more into the finisher — a 3-hit string.

export const MOVES = {
  light: {
    key: 'light',
    label: 'Jab',
    startup: 4, active: 3, recovery: 8,
    range: 66, damage: 4,
    hitstun: 11, blockstun: 7, chip: 0,
    meter: 7, hitstop: 4,
    knockdown: false, projectile: false,
  },
  light2: {
    key: 'light2',
    label: 'Cross',
    startup: 4, active: 3, recovery: 9,
    range: 70, damage: 5,
    hitstun: 12, blockstun: 8, chip: 0,
    meter: 8, hitstop: 5,
    knockdown: false, projectile: false,
  },
  finisher: {
    key: 'finisher',
    label: 'Finisher',
    startup: 9, active: 4, recovery: 16,
    range: 88, damage: 10,
    hitstun: 20, blockstun: 12, chip: 1,
    meter: 12, hitstop: 8,
    knockdown: true, projectile: false,
  },
  heavy: {
    key: 'heavy',
    label: 'Heavy',
    startup: 9, active: 4, recovery: 17,
    range: 86, damage: 9,
    hitstun: 17, blockstun: 11, chip: 1,
    meter: 10, hitstop: 7,
    knockdown: false, projectile: false,
  },
  kick: {
    key: 'kick',
    label: 'Sweep',
    startup: 7, active: 4, recovery: 14,
    range: 106, damage: 7,
    hitstun: 15, blockstun: 9, chip: 1,
    meter: 9, hitstop: 6,
    knockdown: true, projectile: false,
  },
  special: {
    key: 'special',
    label: 'Special',
    startup: 13, active: 2, recovery: 20,
    range: 0, damage: 12,
    hitstun: 18, blockstun: 12, chip: 2,
    meter: 0, hitstop: 8,
    knockdown: false, projectile: true,
  },
};

import { COMBO_SCALE_MIN, COMBO_SCALE_PER_HIT } from './config.js';

// Light chains forward: light -> light2 -> finisher. Anything else ends
// the chain.
export const CHAIN_NEXT = {
  light: 'light2',
  light2: 'finisher',
};

// Per-fighter tuning on top of the base table.
const TUNING = {
  ember: {
    light: { startup: 3 },
    heavy: { startup: 8 },
  },
  volt: {
    light: { startup: 5 },
    heavy: { startup: 11 },
    kick: { range: 116 },
  },
  nova: {
    light: { startup: 4 },
    light2: { startup: 3 },
    heavy: { startup: 9 },
  },
  terra: {
    light: { startup: 6, damage: 5 },
    light2: { startup: 6, damage: 6 },
    heavy: { startup: 13, damage: 11 },
    kick: { range: 120 },
    finisher: { damage: 12 },
  },
};

// Projectiles: Ember throws a quick fireball, Volt a slower shockwave,
// Nova a fast starburst, Terra a heavy rock shard.
export const PROJECTILES = {
  ember: { speed: 9.5, size: 26, color: '#ff7b24', glow: '#ffb347' },
  volt: { speed: 6.5, size: 34, color: '#37c8ff', glow: '#8ef1ff' },
  nova: { speed: 8.0, size: 30, color: '#c86bff', glow: '#ff5da2' },
  terra: { speed: 5.5, size: 38, color: '#7ddc4f', glow: '#b7ff5e' },
};

/** The full move table for one fighter id ('ember' | 'volt' | 'nova' | 'terra'). */
export function movesFor(fighterId) {
  const tuning = TUNING[fighterId] ?? {};
  const out = {};
  for (const [key, base] of Object.entries(MOVES)) {
    out[key] = { ...base, ...(tuning[key] ?? {}) };
  }
  return out;
}

/** Total frames of a move: startup + active + recovery. */
export function totalFrames(move) {
  return move.startup + move.active + move.recovery;
}

/**
 * Damage of a move landing as the n-th hit of a combo (n = hits already
 * landed in this combo: 0 for the first hit). Later hits scale down,
 * never below the floor.
 */
export function comboScaledDamage(move, comboCount) {
  const scale = Math.max(COMBO_SCALE_MIN, 1 - COMBO_SCALE_PER_HIT * comboCount);
  return Math.max(1, Math.round(move.damage * scale));
}
