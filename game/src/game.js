// Prism Breaker — the state machine and the rules. States: title, ready
// (ball riding the paddle), playing, waveclear (banner between waves),
// gameover. Owns score, combo, lives, wave, effects and every collision.

import {
  BALL_BASE_SPEED, BALL_MAX_SPEED, BALL_MIN_VY, BALL_RALLY_SPEED, BALL_WAVE_SPEED,
  COMBO_MAX, COMBO_STEP, LASER_PERIOD_MS, LASER_SECONDS, LASER_SPEED, MAX_BOUNCE_ANGLE,
  MAX_LIVES, PADDLE_SPEED, PADDLE_Y, POWERUP_CHANCE, POWERUP_FALL_SPEED, ROW_COLORS,
  SCORE_BRICK, SCORE_TOUGH_BONUS, SCORE_WAVE_CLEAR, SLOW_SECONDS, START_LIVES, STAGE_H, STAGE_W,
} from './config.js';
import { breakableCount, buildWave } from './levels.js';
import {
  ballSpeed, brickRect, createBall, createBolt, createPaddle, createPowerUp,
  paddleWidth, setBallSpeed, spawnFloatText, spawnShards, updateFloatTexts, updateParticles,
} from './entities.js';
import { makeRandom, pickWeighted } from './random.js';
import { POWERUP_KINDS } from './config.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';

export class Game {
  constructor(canvas, seed) {
    this.canvas = canvas;
    this.input = new Input(canvas);
    this.sound = new SoundBank();
    this.random = makeRandom(seed);
    this.state = 'title';
    this.paused = false;
    this.frozen = false;      // screenshot staging: render one scene, never advance
    this.nowMs = 0;
    this.score = 0;
    this.hiScore = 30000;
    this.lives = START_LIVES;
    this.wave = 1;
    this.bricks = buildWave(1);
    this.paddle = createPaddle();
    this.balls = [];
    this.bolts = [];
    this.powerups = [];
    this.particles = [];
    this.texts = [];
    this.rallyBricks = 0;     // bricks broken since the ball last touched the paddle
    this.slowUntil = 0;
    this.stateTimer = 0;
    this.shake = 0;
    this.stars = this._makeStars();
  }

  _makeStars() {
    const stars = [];
    for (let i = 0; i < 110; i++) {
      stars.push({
        x: this.random.range(0, STAGE_W),
        y: this.random.range(0, STAGE_H),
        size: this.random.range(0.6, 2.2),
        phase: this.random.range(0, Math.PI * 2),
      });
    }
    return stars;
  }

  comboMult() {
    return Math.min(COMBO_MAX, 1 + Math.floor(this.rallyBricks / COMBO_STEP));
  }

  slowActive() { return this.nowMs < this.slowUntil; }

  waveBallSpeed() {
    const base = BALL_BASE_SPEED + (this.wave - 1) * BALL_WAVE_SPEED;
    return Math.min(BALL_MAX_SPEED, base) * (this.slowActive() ? 0.62 : 1);
  }

  // ---- run / wave setup -------------------------------------------------

  startRun() {
    this.score = 0;
    this.lives = START_LIVES;
    this.wave = 1;
    this.startWave();
    this.sound.waveClear();
  }

  startWave() {
    this.bricks = buildWave(this.wave);
    this.paddle = createPaddle();
    this.bolts = [];
    this.powerups = [];
    this.rallyBricks = 0;
    this.slowUntil = 0;
    this._serveBall();
    this.state = 'ready';
    this.stateTimer = 1.5;
  }

  _serveBall() {
    const ball = createBall(this.paddle.x + this.paddle.w / 2, PADDLE_Y - 10, 0, this.waveBallSpeed());
    ball.stuck = true;
    this.balls = [ball];
  }

  _launch() {
    for (const ball of this.balls) {
      if (!ball.stuck) continue;
      const angle = this.random.range(-0.42, 0.42);
      const speed = this.waveBallSpeed();
      ball.vx = Math.sin(angle) * speed;
      ball.vy = -Math.cos(angle) * speed;
      ball.stuck = false;
    }
    this.state = 'playing';
    this.sound.launch();
  }

  // ---- per-frame update ---------------------------------------------------

  update(dt) {
    if (this.frozen || this.paused) return;
    this.nowMs += dt * 1000;
    this._handleActions();
    this.particles = updateParticles(this.particles, dt);
    this.texts = updateFloatTexts(this.texts, dt);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 26);

    switch (this.state) {
      case 'ready':
        this._movePaddle(dt);
        this._rideBall();
        this.stateTimer -= dt;
        break;
      case 'playing':
        this._movePaddle(dt);
        this._updateBalls(dt);
        this._updateBolts(dt);
        this._updatePowerups(dt);
        this._updateLasers(dt);
        break;
      case 'waveclear':
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.wave += 1;
          this.startWave();
        }
        break;
      default:
        break; // title and gameover idle; their overlays are drawn by render.js
    }
    for (const brick of this.bricks) if (brick.flash > 0) brick.flash = Math.max(0, brick.flash - dt * 5);
  }

  _handleActions() {
    for (const action of this.input.takeActions()) {
      if (action === 'move' || action === 'confirm') this.sound.unlock();
      if (action === 'mute') {
        const muted = this.sound.toggleMute();
        spawnFloatText(this.texts, STAGE_W / 2, STAGE_H - 90, muted ? 'SOUND OFF' : 'SOUND ON', '#cfc8ff');
      }
      if (action === 'pause' && (this.state === 'playing' || this.state === 'ready')) {
        this.paused = !this.paused;
      }
      if (action !== 'confirm') continue;
      if (this.state === 'title' || this.state === 'gameover') this.startRun();
      else if (this.state === 'ready') this._launch();
    }
  }

  _movePaddle(dt) {
    const width = paddleWidth(this.paddle, this.nowMs);
    if (this.input.pointerX !== null) {
      this.paddle.x = this.input.pointerX - width / 2;
    }
    if (this.input.left) this.paddle.x -= PADDLE_SPEED * dt;
    if (this.input.right) this.paddle.x += PADDLE_SPEED * dt;
    this.paddle.x = Math.max(6, Math.min(STAGE_W - 6 - width, this.paddle.x));
  }

  _rideBall() {
    const width = paddleWidth(this.paddle, this.nowMs);
    for (const ball of this.balls) {
      if (!ball.stuck) continue;
      ball.x = this.paddle.x + width / 2;
      ball.y = PADDLE_Y - ball.r - 2;
    }
  }

  // ---- balls ---------------------------------------------------------------

  _updateBalls(dt) {
    const survivors = [];
    for (const ball of this.balls) {
      this._stepBall(ball, dt);
      if (ball.y - ball.r > STAGE_H + 12) {
        this.sound.loseBall();
        this.shake = 7;
        continue; // the ball is gone
      }
      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > 11) ball.trail.shift();
      survivors.push(ball);
    }
    this.balls = survivors;
    if (this.balls.length === 0) this._loseLife();
  }

  _stepBall(ball, dt) {
    // Sub-step so a fast ball can never tunnel through a brick or the paddle.
    const distance = ballSpeed(ball) * dt;
    const steps = Math.max(1, Math.ceil(distance / (ball.r * 0.6)));
    const sdt = dt / steps;
    for (let i = 0; i < steps; i++) {
      const prevX = ball.x;
      const prevY = ball.y;
      ball.x += ball.vx * sdt;
      ball.y += ball.vy * sdt;
      this._collideWalls(ball);
      this._collidePaddle(ball);
      this._collideBricks(ball, prevX, prevY);
    }
    // Keep the flight readable: never let the ball skim near-horizontally.
    const speed = ballSpeed(ball);
    if (speed > 0 && Math.abs(ball.vy) < speed * BALL_MIN_VY) {
      ball.vy = Math.sign(ball.vy || -1) * speed * BALL_MIN_VY;
      ball.vx = Math.sign(ball.vx || 1) * Math.sqrt(Math.max(0, speed * speed - ball.vy * ball.vy));
    }
  }

  _collideWalls(ball) {
    if (ball.x < ball.r) { ball.x = ball.r; ball.vx = Math.abs(ball.vx); this.sound.wallBounce(); }
    if (ball.x > STAGE_W - ball.r) { ball.x = STAGE_W - ball.r; ball.vx = -Math.abs(ball.vx); this.sound.wallBounce(); }
    if (ball.y < ball.r) { ball.y = ball.r; ball.vy = Math.abs(ball.vy); this.sound.wallBounce(); }
  }

  _collidePaddle(ball) {
    if (ball.vy <= 0) return;
    const width = paddleWidth(this.paddle, this.nowMs);
    const top = PADDLE_Y;
    if (ball.y + ball.r < top || ball.y - ball.r > top + this.paddle.h) return;
    if (ball.x < this.paddle.x - ball.r || ball.x > this.paddle.x + width + ball.r) return;
    const center = this.paddle.x + width / 2;
    let offset = Math.max(-1, Math.min(1, (ball.x - center) / (width / 2)));
    // A dead-centre hit would send the ball straight up and down the same
    // channel forever; nudge it a breath off axis so the rally always moves.
    if (Math.abs(offset) < 0.05) offset = this.random.next() < 0.5 ? -0.07 : 0.07;
    const angle = offset * MAX_BOUNCE_ANGLE;
    const speed = Math.min(BALL_MAX_SPEED, ballSpeed(ball) + this.rallyBricks * BALL_RALLY_SPEED);
    ball.vx = Math.sin(angle) * speed;
    ball.vy = -Math.cos(angle) * speed;
    ball.y = top - ball.r - 0.5;
    this.rallyBricks = 0; // the rally ends; the combo resets
    this.sound.paddleBounce();
  }

  _collideBricks(ball, prevX, prevY) {
    for (const brick of this.bricks) {
      if (!brick.alive) continue;
      const rect = brickRect(brick);
      const nearX = Math.max(rect.x, Math.min(ball.x, rect.x + rect.w));
      const nearY = Math.max(rect.y, Math.min(ball.y, rect.y + rect.h));
      const dx = ball.x - nearX;
      const dy = ball.y - nearY;
      if (dx * dx + dy * dy > ball.r * ball.r) continue;
      // Bounce along the axis the ball entered from, judged by where it was.
      const wasAbove = prevY + ball.r <= rect.y + 1;
      const wasBelow = prevY - ball.r >= rect.y + rect.h - 1;
      const wasLeft = prevX + ball.r <= rect.x + 1;
      const wasRight = prevX - ball.r >= rect.x + rect.w - 1;
      if (wasAbove) { ball.vy = -Math.abs(ball.vy); ball.y = rect.y - ball.r - 0.5; }
      else if (wasBelow) { ball.vy = Math.abs(ball.vy); ball.y = rect.y + rect.h + ball.r + 0.5; }
      else if (wasLeft) { ball.vx = -Math.abs(ball.vx); ball.x = rect.x - ball.r - 0.5; }
      else if (wasRight) { ball.vx = Math.abs(ball.vx); ball.x = rect.x + rect.w + ball.r + 0.5; }
      else if (Math.abs(dx) > Math.abs(dy)) ball.vx = dx > 0 ? Math.abs(ball.vx) : -Math.abs(ball.vx);
      else ball.vy = dy > 0 ? Math.abs(ball.vy) : -Math.abs(ball.vy);
      this._damageBrick(brick, 'ball');
      return; // one brick per sub-step keeps the bounce honest
    }
  }

  // ---- bricks, scoring, power-ups -------------------------------------------

  _damageBrick(brick, cause) {
    if (!brick.alive || brick.steel) {
      if (brick.steel) this.sound.wallBounce();
      return;
    }
    brick.hp -= 1;
    brick.flash = 1;
    if (brick.hp > 0) {
      this.sound.brickCrack();
      return;
    }
    brick.alive = false;
    this.rallyBricks += 1;
    const mult = this.comboMult();
    let points = SCORE_BRICK * mult;
    if (brick.maxHp === 2) points += SCORE_TOUGH_BONUS * mult;
    this.score += points;
    const rect = brickRect(brick);
    const color = ROW_COLORS[brick.row % ROW_COLORS.length];
    spawnShards(this.particles, rect.x + rect.w / 2, rect.y + rect.h / 2, color, this.random);
    spawnFloatText(this.texts, rect.x + rect.w / 2, rect.y, `+${points}`, color);
    this.sound.brickBreak(this.rallyBricks);
    if (brick.explosive) this._explode(brick);
    else if (cause === 'ball' && this.random.chance(POWERUP_CHANCE)) this._dropPowerUp(rect);
    if (breakableCount(this.bricks) === 0 && this.state === 'playing') this._clearWave();
  }

  _explode(brick) {
    this.sound.explosion();
    this.shake = 9;
    const rect = brickRect(brick);
    spawnShards(this.particles, rect.x + rect.w / 2, rect.y + rect.h / 2, '#ffffff', this.random, 22);
    for (const other of this.bricks) {
      if (!other.alive || other === brick || other.steel) continue;
      if (Math.abs(other.col - brick.col) <= 1 && Math.abs(other.row - brick.row) <= 1) {
        other.hp = 0;
        other.alive = false;
        this.score += SCORE_BRICK * this.comboMult();
        const r = brickRect(other);
        spawnShards(this.particles, r.x + r.w / 2, r.y + r.h / 2, ROW_COLORS[other.row % ROW_COLORS.length], this.random, 7);
        if (other.explosive) this._explode(other);
      }
    }
  }

  _dropPowerUp(rect) {
    const kind = pickWeighted(this.random, POWERUP_KINDS);
    this.powerups.push(createPowerUp(rect.x + rect.w / 2, rect.y + rect.h / 2, kind));
  }

  _clearWave() {
    const bonus = SCORE_WAVE_CLEAR * this.wave;
    this.score += bonus;
    spawnFloatText(this.texts, STAGE_W / 2, STAGE_H / 2, `WAVE BONUS +${bonus}`, '#ffd23d');
    this.sound.waveClear();
    this.state = 'waveclear';
    this.stateTimer = 2.0;
  }

  _loseLife() {
    this.lives -= 1;
    this.rallyBricks = 0;
    if (this.lives < 0) {
      this.state = 'gameover';
      if (this.score > this.hiScore) this.hiScore = this.score;
      this.sound.gameOver();
      return;
    }
    this.paddle.wideUntil = 0;
    this.paddle.laserUntil = 0;
    this.slowUntil = 0;
    this.powerups = [];
    this.bolts = [];
    this._serveBall();
    this.state = 'ready';
    this.stateTimer = 1.5;
  }

  // ---- bolts and power-ups ----------------------------------------------------

  _updateLasers(dt) {
    if (this.nowMs >= this.paddle.laserUntil || this.state !== 'playing') return;
    if (this.nowMs - this.paddle.lastShotAt < LASER_PERIOD_MS) return;
    this.paddle.lastShotAt = this.nowMs;
    const width = paddleWidth(this.paddle, this.nowMs);
    this.bolts.push(createBolt(this.paddle.x + 8, PADDLE_Y - 14));
    this.bolts.push(createBolt(this.paddle.x + width - 12, PADDLE_Y - 14));
    this.sound.laserShot();
  }

  _updateBolts(dt) {
    for (const bolt of this.bolts) {
      bolt.y -= LASER_SPEED * dt;
      if (bolt.y + bolt.h < 70) { bolt.alive = false; continue; }
      for (const brick of this.bricks) {
        if (!brick.alive) continue;
        const rect = brickRect(brick);
        if (bolt.x + bolt.w > rect.x && bolt.x < rect.x + rect.w && bolt.y < rect.y + rect.h && bolt.y + bolt.h > rect.y) {
          bolt.alive = false;
          if (!brick.steel) this._damageBrick(brick, 'bolt');
          break;
        }
      }
    }
    this.bolts = this.bolts.filter((b) => b.alive);
  }

  _updatePowerups(dt) {
    const width = paddleWidth(this.paddle, this.nowMs);
    for (const drop of this.powerups) {
      drop.y += POWERUP_FALL_SPEED * dt;
      drop.spin += dt * 4;
      if (!drop.alive) continue;
      const caught = drop.y + drop.h >= PADDLE_Y && drop.y <= PADDLE_Y + this.paddle.h + 6
        && drop.x + drop.w >= this.paddle.x && drop.x <= this.paddle.x + width;
      if (caught) {
        drop.alive = false;
        this._applyPowerUp(drop.kind, drop);
      } else if (drop.y > STAGE_H + 8) {
        drop.alive = false;
      }
    }
    this.powerups = this.powerups.filter((d) => d.alive);
  }

  _applyPowerUp(kind, drop) {
    const label = { WIDE: 'WIDE PADDLE', MULTI: 'MULTIBALL', SLOW: 'SLOW-MO', LASER: 'LASERS', LIFE: 'EXTRA LIFE' }[kind];
    spawnFloatText(this.texts, drop.x + drop.w / 2, PADDLE_Y - 26, label, POWERUP_KINDS[kind].color);
    this.sound.powerUp();
    switch (kind) {
      case 'WIDE':
        this.paddle.wideUntil = this.nowMs + 12000;
        break;
      case 'LASER':
        this.paddle.laserUntil = this.nowMs + LASER_SECONDS * 1000;
        this.paddle.lastShotAt = 0;
        break;
      case 'SLOW':
        this.slowUntil = this.nowMs + SLOW_SECONDS * 1000;
        for (const ball of this.balls) if (!ball.stuck) setBallSpeed(ball, ballSpeed(ball) * 0.62);
        break;
      case 'LIFE':
        this.lives = Math.min(MAX_LIVES, this.lives + 1);
        break;
      case 'MULTI': {
        const sources = this.balls.filter((b) => !b.stuck);
        for (const src of sources) {
          if (this.balls.length >= 6) break;
          for (const tilt of [-0.5, 0.5]) {
            if (this.balls.length >= 6) break;
            const speed = ballSpeed(src);
            const angle = Math.atan2(src.vx, -src.vy) + tilt;
            const extra = createBall(src.x, src.y, 0, speed);
            extra.vx = Math.sin(angle) * speed;
            extra.vy = -Math.cos(angle) * speed;
            this.balls.push(extra);
          }
        }
        break;
      }
      default:
        break;
    }
  }

  // ---- screenshot staging -----------------------------------------------------
  // A staged scene is a real run of this same update loop: the paddle plays
  // itself, tracking the lowest ball, for a fixed number of fixed-length steps
  // from a fixed seed. Deterministic, and the render is the game's own.

  autopilotStep(dt, recover = true, aimError = 0) {
    const live = this.balls.filter((b) => !b.stuck);
    if (live.length > 0) {
      const target = live.reduce((a, b) => (a.y > b.y ? a : b));
      const width = paddleWidth(this.paddle, this.nowMs);
      const center = this.paddle.x + width / 2;
      // Aim a little off the ball's centre, drifting slowly, so returns leave
      // at an angle and the rally keeps travelling instead of bouncing
      // straight up and down one cleared channel. aimError widens the miss
      // on purpose: the game-over scene is staged by a fallible pilot.
      const aim = target.x + 34 * Math.sin(this.nowMs * 0.00035) + aimError * Math.sin(this.nowMs * 0.0011);
      const dx = aim - center;
      this.paddle.x += Math.max(-PADDLE_SPEED * 1.35 * dt, Math.min(PADDLE_SPEED * 1.35 * dt, dx));
      this.paddle.x = Math.max(6, Math.min(STAGE_W - 6 - width, this.paddle.x));
      this.input.pointerX = null;
    }
    if (this.state === 'ready') this._launch();
    this.update(dt);
    // The autopilot never pauses; with recover set it never loses the run mid-scene.
    if (this.state === 'gameover' && recover) {
      this.lives = 2;
      this._serveBall();
      this.state = 'ready';
    }
    if (this.state === 'waveclear') {
      this.stateTimer = 0; // roll straight into the next wave's serve
    }
  }
}
