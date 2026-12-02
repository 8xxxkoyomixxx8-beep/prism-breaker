// Prism Breaker — boot. Wires the canvas to the game, runs the frame loop,
// and stages the deterministic scenes the screenshots are taken from
// (?shot=title|play|wave|over&seed=N): a staged scene is the game's own
// autopilot playing real fixed steps from a fixed seed, then freezing.

import { Game } from './game.js';
import { render } from './render.js';
import { createPowerUp, spawnShards } from './entities.js';
import { brickRect } from './entities.js';
import { ROW_COLORS } from './config.js';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) && seedParam > 0 ? Math.floor(seedParam) : (Date.now() % 2147483647) + 1;

const game = new Game(canvas, seed);
const shot = params.get('shot');
if (shot) stageShot(game, shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, Math.max(0, (now - last) / 1000));
  last = now;
  game.update(dt);
  render(ctx, game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function stageShot(g, kind) {
  const step = 1 / 60;
  if (kind === 'title') {
    g.frozen = true;
    return;
  }
  g.startRun();
  if (kind === 'play') {
    for (let i = 0; i < 60 * 16; i++) g.autopilotStep(step);
    settleIntoPlay(g, step);
    waitForOpenBall(g, step);
    decorate(g);
  } else if (kind === 'wave') {
    let steps = 0;
    while (steps < 60 * 300 && !(g.wave >= 3 && g.state === 'playing')) {
      g.autopilotStep(step);
      steps++;
    }
    for (let i = 0; i < 60 * 6; i++) g.autopilotStep(step);
    settleIntoPlay(g, step);
    if (g.balls.length < 3) g._applyPowerUp('MULTI', { x: g.paddle.x, w: 46 });
    waitForOpenBall(g, step);
    decorate(g);
  } else if (kind === 'over') {
    // First a competent pilot plays a real run for a while, so the finale has
    // a score and a battle-worn wall; then the same pilot turns fallible
    // (aim error, no recovery) and loses what is left, for real: the end
    // screen shows the score and the wall exactly as the loss left them.
    for (let i = 0; i < 60 * 22; i++) g.autopilotStep(step);
    let steps = 0;
    while (g.state !== 'gameover' && steps < 60 * 300) {
      g.autopilotStep(step, false, 95);
      steps++;
    }
    if (g.state !== 'gameover') {
      // The pilot survived the whole cap; present the end screen directly.
      g.lives = 0;
      g.balls = [];
      if (g.score > g.hiScore) g.hiScore = g.score;
      g.state = 'gameover';
    }
    g.texts = [];
    g.powerups = [];
    g.slowUntil = 0;
    g.paddle.wideUntil = 0;
    g.paddle.laserUntil = 0;
  }
  g.frozen = true;
}

// If the simulation stopped between waves or on a serve, play on until a ball
// is genuinely in flight, so the shot shows the game mid-action.
function settleIntoPlay(g, step) {
  let guard = 0;
  while (g.state !== 'playing' && guard < 60 * 20) {
    g.autopilotStep(step);
    guard++;
  }
  for (let i = 0; i < 45; i++) g.autopilotStep(step);
  if (g.state !== 'playing' || g.balls.length === 0 || g.balls.every((b) => b.stuck)) {
    // The scene settled between rallies (or the last ball fell on the final
    // steps): serve a fresh ball and let it fly before freezing.
    g._serveBall();
    g.state = 'playing';
    g._launch();
    for (let i = 0; i < 30; i++) g.autopilotStep(step);
  }
}

// Play on until at least one ball is out in the open field — a frozen frame
// whose only ball is hidden behind the HUD band or the wall reads as empty.
function waitForOpenBall(g, step) {
  let guard = 0;
  while (guard < 60 * 10) {
    const open = g.balls.some((b) => !b.stuck && b.y > 110 && b.y < 520);
    if (open && g.state === 'playing') return;
    g.autopilotStep(step);
    guard++;
  }
}

// A falling capsule and a fresh burst of shards, spawned at the freeze so the
// still frame carries the game's motion in it.
function decorate(g) {
  const ball = g.balls[0];
  if (ball) g.powerups.push(createPowerUp(ball.x, 300, 'MULTI'));
  const alive = g.bricks.filter((b) => b.alive && !b.steel);
  if (alive.length > 0) {
    const brick = alive[Math.floor(alive.length / 2)];
    const rect = brickRect(brick);
    spawnShards(g.particles, rect.x + rect.w / 2, rect.y + rect.h / 2,
      ROW_COLORS[brick.row % ROW_COLORS.length], g.random, 14);
  }
}
