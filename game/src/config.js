// config.js — every tunable number for Rooftop Rumble in one place.
// Canvas, stage, physics, health, timer and feel constants.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// The rooftop floor: fighters stand on this line.
export const GROUND_Y = 560;
// Stage walls: fighters cannot walk past these x positions.
export const STAGE_MIN_X = 64;
export const STAGE_MAX_X = 1216;

export const GRAVITY = 0.8;
export const JUMP_VELOCITY = -13.5;

export const MAX_HP = 100;
export const MAX_METER = 100;
export const SPECIAL_COST = 50;
export const ROUND_TIME_SECONDS = 60;
export const ROUNDS_TO_WIN = 2;

// Feel: hitstop (freeze frames) and shake (pixels) on a KO.
export const KO_HITSTOP = 22;
export const KO_SHAKE = 14;
// How long the loser lies there before the round-end banner state.
export const KO_PAUSE_FRAMES = 24;
// Round-end banner hangs around this long before the next intro.
export const ROUND_END_FRAMES = 240;
// "ROUND n" + "FIGHT!" intro length.
export const INTRO_FRAMES = 210;

// Steps per second: the game simulates at a fixed 60 Hz.
export const STEPS_PER_SECOND = 60;

// A walking fighter kicks up dust this often (frames between puffs).
export const WALK_DUST_EVERY_FRAMES = 18;

// --- Combo system ---------------------------------------------------------
// Landing hits in a row builds a combo. The counter stays alive this long
// (frames) after the last hit; chaining light attacks refreshes it.
export const COMBO_WINDOW_FRAMES = 50;
// Damage of the n-th hit in a combo scales down, never below this floor.
export const COMBO_SCALE_PER_HIT = 0.08;
export const COMBO_SCALE_MIN = 0.6;

// --- Parry ----------------------------------------------------------------
// If a fighter starts blocking within this many frames before a melee hit
// lands, the blow is parried: no damage, the attacker staggers, and the
// parrying fighter gains meter.
export const PARRY_WINDOW_FRAMES = 12;
export const PARRY_STAGGER_FRAMES = 30;
export const PARRY_METER_GAIN = 15;

// --- Gamepad --------------------------------------------------------------
// Stick dead zones for the Gamepad API: below this the stick reads as
// centered. Vertical moves need a firmer push than horizontal ones.
export const PAD_AXIS_DEADZONE = 0.4;
export const PAD_AXIS_VERTICAL = 0.5;

// The select screen cycles through fighters in this order.
export const FIGHTER_ORDER = ['ember', 'volt', 'nova', 'terra'];

// --- Stages ---------------------------------------------------------------
// Three arenas, all the same rooftop — only the sky, lights and dressing
// change. A stage never changes reach, speed, damage or any other rule:
// it is pure visual variety, so a match plays identically on any one.
export const STAGES = [
  { id: 'dusk', name: 'DUSK ROOFTOP', blurb: 'Sunset neon over the city' },
  { id: 'midnight', name: 'MIDNIGHT CITY', blurb: 'Late-night lights, full moon' },
  { id: 'dawn', name: 'DAWN RAIN', blurb: 'Rainy dawn over the city' },
];
export const STAGE_ORDER = ['dusk', 'midnight', 'dawn'];

/** The stage definition for an id (falls back to the dusk rooftop). */
export function stageDef(stageId) {
  return STAGES.find((s) => s.id === stageId) ?? STAGES[0];
}

// --- Menu keys ------------------------------------------------------------
// T cycles the stage on the select screen; 3 (or H) opens the move list
// from the title screen, and H toggles it over a paused fight.
// 4 opens training mode from the title screen; B cycles the training
// dummy (still -> block -> jump) and R resets the training positions.
export const STAGE_CYCLE_KEY = 'KeyT';
export const MOVE_LIST_KEYS = ['Digit3', 'KeyH'];
export const TRAINING_KEY = 'Digit4';
export const DUMMY_CYCLE_KEY = 'KeyB';

// --- Training mode --------------------------------------------------------
// The dummy never attacks. Its behaviour cycles through three modes:
// 'still' stands idle, 'block' holds its guard, 'jump' hops in place.
// The jump timer is in frames: how long the dummy waits between hops
// (75 frames is about 1.25 seconds at the 60 steps/s simulation rate).
// Training entry itself is keyboard-only (key 4 on the title screen);
// no gamepad button is bound to it.
export const DUMMY_MODES = ['still', 'block', 'jump'];
export const DUMMY_JUMP_EVERY_FRAMES = 75;

// Fighter definitions: size, speed and look. Ember is slim and quick,
// Volt is bulky, slower, and hits harder with a longer reach. Nova is a
// balanced star fighter with a fast projectile; Terra is a huge, slow
// grappler-style brawler with the longest reach and the hardest hits.
export const FIGHTERS = {
  ember: {
    id: 'ember',
    name: 'EMBER',
    fullName: 'Kira "Ember"',
    height: 124,
    halfWidth: 26,
    walkSpeed: 4.4,
    // crimson body, orange trim, dark charcoal pants
    body: '#e5383b',
    trim: '#ff7b24',
    dark: '#2b2b33',
    skin: '#f2c29b',
    accent: '#ffb347',
    blurb: 'Fast and fiery. Quick jabs, blazing fireball.',
    stats: { speed: 0.9, power: 0.55, reach: 0.55 },
  },
  volt: {
    id: 'volt',
    name: 'VOLT',
    fullName: 'Jolt "Volt"',
    height: 140,
    halfWidth: 32,
    walkSpeed: 3.5,
    // electric blue body, cyan trim, navy pants
    body: '#2f6df6',
    trim: '#37c8ff',
    dark: '#1d2440',
    skin: '#e8b98d',
    accent: '#8ef1ff',
    blurb: 'Slow and heavy. Long reach, crushing blows.',
    stats: { speed: 0.55, power: 0.95, reach: 0.85 },
  },
  nova: {
    id: 'nova',
    name: 'NOVA',
    fullName: 'Mira "Nova"',
    height: 128,
    halfWidth: 28,
    walkSpeed: 4.0,
    // royal purple body, magenta trim, deep violet pants
    body: '#8a3ffc',
    trim: '#ff5da2',
    dark: '#241b33',
    skin: '#f6c9a0',
    accent: '#ffd166',
    blurb: 'Balanced star. Swift chains, a fast starburst.',
    stats: { speed: 0.75, power: 0.7, reach: 0.7 },
  },
  terra: {
    id: 'terra',
    name: 'TERRA',
    fullName: 'Brutus "Terra"',
    height: 148,
    halfWidth: 36,
    walkSpeed: 3.2,
    // moss green body, lime trim, dark earth pants
    body: '#3f9e4d',
    trim: '#b7ff5e',
    dark: '#12291f',
    skin: '#d9a06b',
    accent: '#ffe066',
    blurb: 'A walking boulder. Slow, huge, hits like a landslide.',
    stats: { speed: 0.4, power: 1.0, reach: 0.95 },
  },
};

// Alt palettes for player 2 in a mirror match.
export const ALT_PALETTES = {
  ember: { body: '#8a3ffc', trim: '#ff5da2', dark: '#241b33', skin: '#f2c29b', accent: '#d0a2ff' },
  volt: { body: '#0fa968', trim: '#b7ff5e', dark: '#12291f', skin: '#e8b98d', accent: '#c9ff8a' },
  nova: { body: '#e5383b', trim: '#ffb347', dark: '#2b1a1a', skin: '#f6c9a0', accent: '#ff7b24' },
  terra: { body: '#2f6df6', trim: '#37c8ff', dark: '#1d2440', skin: '#d9a06b', accent: '#8ef1ff' },
};
