// The moving pieces of Prism Breaker as plain objects plus their geometry.
// The game state machine (game.js) owns the rules; this file only knows how a
// piece is made, where its rectangle is, and how it drifts frame to frame.

import {
  BALL_R, BRICK_GAP, BRICK_H, BRICK_W, PADDLE_H, PADDLE_W, PADDLE_WIDE_SCALE, PADDLE_Y,
  POWERUP_H, POWERUP_W, STAGE_W, WALL_LEFT, WALL_TOP,
} from './config.js';

export function brickRect(brick) {
  return {
    x: WALL_LEFT + brick.col * (BRICK_W + BRICK_GAP),
    y: WALL_TOP + brick.row * (BRICK_H + BRICK_GAP),
    w: BRICK_W,
    h: BRICK_H,
  };
}

export function createPaddle() {
  return {
    x: STAGE_W / 2 - PADDLE_W / 2,
    y: PADDLE_Y,
    w: PADDLE_W,
    h: PADDLE_H,
    wideUntil: 0,   // ms timestamp while the WIDE power-up lasts
    laserUntil: 0,  // ms timestamp while the LASER power-up lasts
    lastShotAt: 0,
  };
}

export function paddleWidth(paddle, now) {
  return paddle.w * (now < paddle.wideUntil ? PADDLE_WIDE_SCALE : 1);
}

export function createBall(x, y, angle, speed) {
  return {
    x, y,
    vx: Math.sin(angle) * speed,
    vy: -Math.cos(angle) * speed,
    r: BALL_R,
    stuck: false,     // riding the paddle, waiting for a launch
    trail: [],        // recent positions, drawn as a comet tail
  };
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

export function setBallSpeed(ball, speed) {
  const current = ballSpeed(ball) || 1;
  ball.vx = (ball.vx / current) * speed;
  ball.vy = (ball.vy / current) * speed;
}

export function createBolt(x, y) {
  return { x, y, w: 4, h: 14, alive: true };
}

export function createPowerUp(x, y, kind) {
  return { x: x - POWERUP_W / 2, y, w: POWERUP_W, h: POWERUP_H, kind, alive: true, spin: 0 };
}

// A burst of shards when a brick breaks; colour comes from the brick's row.
export function spawnShards(particles, x, y, color, random, count = 12) {
  for (let i = 0; i < count; i++) {
    const angle = random.range(0, Math.PI * 2);
    const speed = random.range(40, 260);
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 60,
      life: random.range(0.3, 0.7),
      age: 0,
      size: random.range(2, 5),
      color,
    });
  }
}

export function updateParticles(particles, dt) {
  for (const p of particles) {
    p.age += dt;
    p.vy += 420 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  return particles.filter((p) => p.age < p.life);
}

// Rising score text ("+250 x4") that fades as it climbs.
export function spawnFloatText(texts, x, y, text, color) {
  texts.push({ x, y, text, color, age: 0, life: 0.9 });
}

export function updateFloatTexts(texts, dt) {
  for (const t of texts) {
    t.age += dt;
    t.y -= 44 * dt;
  }
  return texts.filter((t) => t.age < t.life);
}
