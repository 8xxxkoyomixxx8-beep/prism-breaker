// Prism Breaker — every tuning number in one place.
// The stage is a fixed 960x640 field; the HUD band lives in the top 64 px and
// the brick wall starts below it, so the score, wave and lives never overlap play.

export const STAGE_W = 960;
export const STAGE_H = 640;
export const HUD_H = 64;
export const WALL_TOP = 108;          // y of the first brick row
export const WALL_LEFT = 48;          // x of the first brick column
export const BRICK_COLS = 12;
export const BRICK_W = 72;
export const BRICK_H = 24;
export const BRICK_GAP = 4;
export const WALL_W = BRICK_COLS * BRICK_W + (BRICK_COLS - 1) * BRICK_GAP;

export const PADDLE_W = 118;
export const PADDLE_H = 14;
export const PADDLE_Y = STAGE_H - 42;
export const PADDLE_SPEED = 760;      // px/s on the keyboard
export const PADDLE_WIDE_SCALE = 1.55;

export const BALL_R = 8;
export const BALL_BASE_SPEED = 430;   // px/s on wave 1
export const BALL_WAVE_SPEED = 26;    // +px/s per wave
export const BALL_RALLY_SPEED = 3.2;  // +px/s per brick broken in one rally
export const BALL_MAX_SPEED = 860;
export const BALL_MIN_VY = 0.34;      // keep bounces from going near-horizontal
export const MAX_BOUNCE_ANGLE = 1.13; // radians from vertical at the paddle edge

export const START_LIVES = 3;
export const MAX_LIVES = 6;

export const SCORE_BRICK = 50;
export const SCORE_TOUGH_BONUS = 40;
export const SCORE_WAVE_CLEAR = 500; // multiplied by the wave number
export const COMBO_STEP = 2;          // rally bricks per +1 multiplier
export const COMBO_MAX = 8;

export const POWERUP_CHANCE = 0.22;
export const POWERUP_FALL_SPEED = 148;
export const POWERUP_W = 46;
export const POWERUP_H = 20;
export const WIDE_SECONDS = 12;
export const SLOW_SECONDS = 8;
export const LASER_SECONDS = 10;
export const LASER_PERIOD_MS = 190;
export const LASER_SPEED = 640;

// One colour per wall row, cycling: hot at the top, cool at the bottom.
export const ROW_COLORS = [
  '#ff3d7f', '#ff7a3d', '#ffd23d', '#7dff3d',
  '#3dffc8', '#3db9ff', '#7a5cff', '#ff3dd2',
];

// Power-up kinds: letter shown on the capsule, colour, and draw weight.
export const POWERUP_KINDS = {
  WIDE:  { letter: 'W', color: '#3dffc8', weight: 30 },
  MULTI: { letter: 'M', color: '#ffd23d', weight: 25 },
  SLOW:  { letter: 'S', color: '#3db9ff', weight: 20 },
  LASER: { letter: 'L', color: '#ff3d7f', weight: 15 },
  LIFE:  { letter: '1UP', color: '#7dff3d', weight: 10 },
};
