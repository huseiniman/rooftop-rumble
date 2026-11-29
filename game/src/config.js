// Rooftop Rumble — shared constants: view, physics, fighters, stages, rules.
// Four fighters, three arenas, combo + parry tuning, training-mode keys.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const GROUND_Y = 600;
export const GRAVITY = 0.8;
export const JUMP_VY = -14;

export const MAX_HP = 100;
export const MAX_METER = 100;
export const ROUND_TIME = 60;
export const ROUNDS_TO_WIN = 2;

export const INTRO_FRAMES = 100;
export const ROUND_END_FRAMES = 180;
export const MATCH_END_FRAMES = 240;
// Intro and round-end are short on purpose: the headless clock runs
// ~21-27 steps/s, and the play test waits ~5.5 s for the intro to end
// and ~11 s for the next round to start.

// Combo: a chain keeps a counter for COMBO_WINDOW frames; each extra hit
// scales its damage by COMBO_SCALE, never below COMBO_FLOOR of base.
export const COMBO_WINDOW = 50;
export const COMBO_SCALE = 0.08;
export const COMBO_FLOOR = 0.6;

// Parry: blocking within PARRY_WINDOW frames of the hit negates it,
// staggers the attacker for PARRY_STAGGER frames and grants meter.
// A guard held longer than the window blocks normally (chip only).
export const PARRY_WINDOW = 12;
export const PARRY_STAGGER = 30;
export const PARRY_METER = 15;

export const GAMEPAD_DEADZONE = 0.25;

// Fighters: height in px, walk speed, and the palette the sprite uses.
// Ember is fast and light; Volt is slow and heavy; Nova is balanced with
// a fast projectile; Terra is the slowest tank with the hardest hits.
export const FIGHTERS = {
  ember: {
    id: 'ember', name: 'EMBER', fullName: 'Kira', height: 124, walk: 4.4,
    skin: '#f2c19b', torso: '#c22e2e', torsoDark: '#7d1a1a', pants: '#2b2b3a',
    accent: '#ff7a2f', emblem: 'flame', hair: 'spiky', proj: 'fireball',
  },
  volt: {
    id: 'volt', name: 'VOLT', fullName: 'Jolt', height: 140, walk: 3.5,
    skin: '#e8b98d', torso: '#2456c8', torsoDark: '#122a66', pants: '#1c1c26',
    accent: '#4fd2ff', emblem: 'bolt', hair: 'crop', proj: 'shockwave',
  },
  nova: {
    id: 'nova', name: 'NOVA', fullName: 'Mira', height: 128, walk: 4.0,
    skin: '#f6d3b3', torso: '#7a3fd1', torsoDark: '#45207e', pants: '#3a2b52',
    accent: '#ffd94f', emblem: 'star', hair: 'long', proj: 'starburst',
  },
  terra: {
    id: 'terra', name: 'TERRA', fullName: 'Brutus', height: 148, walk: 3.1,
    skin: '#d9a06b', torso: '#5d6b52', torsoDark: '#33402c', pants: '#26221c',
    accent: '#b8c49a', emblem: 'mountain', hair: 'mohawk', proj: 'rock',
  },
};

export const FIGHTER_ORDER = ['ember', 'volt', 'nova', 'terra'];

// Arenas are visual only: the same rules on every rooftop.
export const STAGES = {
  dusk: { id: 'dusk', name: 'DUSK ROOFTOP', tag: 'Sunset neon over the city' },
  midnight: { id: 'midnight', name: 'MIDNIGHT CITY', tag: 'Neon under a full moon' },
  dawn: { id: 'dawn', name: 'DAWN RAIN', tag: 'Sunrise rain on wet stone' },
};
export const STAGE_ORDER = ['dusk', 'midnight', 'dawn'];
export const STAGE_CYCLE_KEY = 'KeyT';

export const MOVE_LIST_KEYS = ['Digit3', 'KeyH'];
export const TRAINING_KEY = 'Digit4';
export const DUMMY_CYCLE_KEY = 'KeyB';
export const DUMMY_MODES = ['still', 'block', 'jump'];
export const DUMMY_JUMP_EVERY_FRAMES = 75;

export function fighterDef(id) {
  return FIGHTERS[id] ?? FIGHTERS.ember;
}

export function stageDef(id) {
  return STAGES[id] ?? STAGES.dusk;
}
