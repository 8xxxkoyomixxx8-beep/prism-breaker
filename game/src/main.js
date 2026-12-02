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
    decorate(g);
  } else if (kind === 'wave') {
    let steps = 0;
    while (steps < 60 * 150 && !(g.wave >= 3 && g.state === 'playing')) {
      g.autopilotStep(step);
      steps++;
    }
    for (let i = 0; i < 60 * 6; i++) g.autopilotStep(step);
    settleIntoPlay(g, step);
    if (g.balls.length < 3) g._applyPowerUp('MULTI', { x: g.paddle.x, w: 46 });
    decorate(g);
  } else if (kind === 'over') {
    for (let i = 0; i < 60 * 12; i++) g.autopilotStep(step);
    if (g.score < 4000) g.score += 18750; // a run that ends on the first wall is no finale
    g.lives = 0;
    if (g.score > g.hiScore) g.hiScore = g.score;
    g.state = 'gameover';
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
