// Rooftop Rumble — frame data. Base moves plus per-fighter tuning,
// the light chain (jab -> cross -> finisher) and projectile stats.

import { COMBO_FLOOR, COMBO_SCALE } from './config.js';

// startup / active / recovery in frames; range in px from the front edge;
// damage, hitstun, blockstun, chip and meter gain on hit.
export const BASE_MOVES = {
  light:    { label: 'Jab',     startup: 4, active: 3, recovery: 8,  range: 66,  damage: 4,  hitstun: 11, blockstun: 7,  chip: 0, meter: 7,  hitstop: 4 },
  light2:   { label: 'Cross',   startup: 5, active: 3, recovery: 9,  range: 70,  damage: 5,  hitstun: 12, blockstun: 8,  chip: 0, meter: 8,  hitstop: 5 },
  finisher: { label: 'Finisher', startup: 8, active: 4, recovery: 16, range: 78,  damage: 10, hitstun: 18, blockstun: 11, chip: 1, meter: 10, hitstop: 7, knockdown: true },
  heavy:    { label: 'Heavy',   startup: 9, active: 4, recovery: 17, range: 86,  damage: 9,  hitstun: 17, blockstun: 11, chip: 1, meter: 10, hitstop: 7 },
  kick:     { label: 'Sweep',   startup: 7, active: 4, recovery: 14, range: 106, damage: 7,  hitstun: 15, blockstun: 9,  chip: 1, meter: 9,  hitstop: 6, knockdown: true },
  special:  { label: 'Special', startup: 13, active: 2, recovery: 20, range: 0,   damage: 12, hitstun: 18, blockstun: 12, chip: 2, meter: 0,  hitstop: 8 },
};

// Per-fighter tweaks on top of the base table.
const TUNING = {
  ember: { light: { startup: 3 }, heavy: { startup: 8 } },
  volt: { light: { startup: 5 }, heavy: { startup: 11 }, kick: { range: 116 } },
  nova: { light: { startup: 4 }, heavy: { startup: 9 }, kick: { range: 110 } },
  terra: { light: { startup: 6 }, heavy: { startup: 12 }, kick: { range: 112 }, finisher: { damage: 11 } },
};

// The light chain: pressing light during the recovery of a chain move
// buffers the next link.
export const CHAIN_NEXT = { light: 'light2', light2: 'finisher' };

// Projectile stats per fighter: speed px/frame, radius px.
export const PROJECTILES = {
  ember: { speed: 9.5, size: 26, name: 'fireball' },
  volt: { speed: 6.5, size: 34, name: 'shockwave' },
  nova: { speed: 8.0, size: 30, name: 'starburst' },
  terra: { speed: 5.5, size: 38, name: 'rock' },
};

// A fighter's full move table: base values with its tuning applied.
export function movesFor(id) {
  const tune = TUNING[id] ?? {};
  const out = {};
  for (const [key, base] of Object.entries(BASE_MOVES)) {
    out[key] = { ...base, ...(tune[key] ?? {}) };
  }
  return out;
}

// Damage of the n-th hit of a combo (n = hits already landed, 0-based):
// each extra hit scales by COMBO_SCALE, floored at COMBO_FLOOR.
// With the base table this gives the 3-hit light chain 4 + 5 + 8 = 17.
export function comboScaledDamage(damage, hitsSoFar) {
  const scale = Math.max(COMBO_FLOOR, 1 - COMBO_SCALE * hitsSoFar);
  return Math.max(1, Math.round(damage * scale));
}
