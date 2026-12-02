// Prism Breaker — every pixel the game draws. Pure presentation: it reads the
// state game.js owns and paints one frame: starfield, wall, paddle, balls,
// bolts, power-up capsules, particles, the HUD band and the overlay screens
// (title, ready, wave clear, pause, game over).

import {
  BRICK_H, BRICK_W, HUD_H, PADDLE_H, POWERUP_KINDS, ROW_COLORS, STAGE_H, STAGE_W,
} from './config.js';
import { brickRect, paddleWidth } from './entities.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function glowText(ctx, text, x, y, { size = 20, color = '#ffffff', align = 'left', font = '"Courier New", monospace', weight = 'bold' } = {}) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.shadowColor = color;
  ctx.shadowBlur = 12;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function render(ctx, game) {
  ctx.save();
  if (game.shake > 0) {
    const t = game.nowMs * 0.09;
    ctx.translate(Math.sin(t) * game.shake * 0.5, Math.cos(t * 1.3) * game.shake * 0.35);
  }
  drawBackground(ctx, game);
  drawBricks(ctx, game);
  drawPowerups(ctx, game);
  drawBolts(ctx, game);
  drawPaddle(ctx, game);
  drawBalls(ctx, game);
  drawParticles(ctx, game);
  drawFloatTexts(ctx, game);
  ctx.restore();
  drawHud(ctx, game);
  drawOverlay(ctx, game);
}

function drawBackground(ctx, game) {
  const grad = ctx.createLinearGradient(0, 0, 0, STAGE_H);
  grad.addColorStop(0, '#0a0430');
  grad.addColorStop(0.55, '#07031a');
  grad.addColorStop(1, '#04020e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  // faint perspective grid on the floor of the field
  ctx.save();
  ctx.strokeStyle = 'rgba(90, 70, 200, 0.13)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= STAGE_W; x += 48) {
    ctx.beginPath(); ctx.moveTo(x, HUD_H); ctx.lineTo(x, STAGE_H); ctx.stroke();
  }
  for (let y = HUD_H + 36; y < STAGE_H; y += 36) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(STAGE_W, y); ctx.stroke();
  }
  ctx.restore();
  for (const star of game.stars) {
    const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(game.nowMs * 0.001 + star.phase));
    ctx.fillStyle = `rgba(200, 210, 255, ${(0.5 * twinkle).toFixed(3)})`;
    ctx.fillRect(star.x, star.y, star.size, star.size);
  }
}

function drawBricks(ctx, game) {
  for (const brick of game.bricks) {
    if (!brick.alive) continue;
    const rect = brickRect(brick);
    const base = ROW_COLORS[brick.row % ROW_COLORS.length];
    ctx.save();
    if (brick.steel) {
      ctx.fillStyle = '#5a6070';
      roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 5);
      ctx.fill();
      ctx.strokeStyle = '#9aa2b5';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#c7cede';
      for (const [rx, ry] of [[7, 6], [rect.w - 7, 6], [7, rect.h - 6], [rect.w - 7, rect.h - 6]]) {
        ctx.beginPath(); ctx.arc(rect.x + rx, rect.y + ry, 2.2, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      ctx.shadowColor = base;
      ctx.shadowBlur = brick.flash > 0 ? 22 : 9;
      ctx.fillStyle = brick.flash > 0 ? '#ffffff' : base;
      roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 5);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      roundRect(ctx, rect.x + 3, rect.y + 3, rect.w - 6, 7, 3);
      ctx.fill();
      if (brick.kind === 'T') {
        ctx.strokeStyle = 'rgba(20, 4, 40, 0.55)';
        ctx.lineWidth = 2.5;
        roundRect(ctx, rect.x + 4, rect.y + 4, rect.w - 8, rect.h - 8, 3);
        ctx.stroke();
        if (brick.hp < brick.maxHp) {
          ctx.strokeStyle = 'rgba(10, 2, 24, 0.8)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(rect.x + 12, rect.y + 4);
          ctx.lineTo(rect.x + 26, rect.y + 13);
          ctx.lineTo(rect.x + 20, rect.y + 20);
          ctx.moveTo(rect.x + rect.w - 10, rect.y + 5);
          ctx.lineTo(rect.x + rect.w - 24, rect.y + 14);
          ctx.stroke();
        }
      }
      if (brick.explosive) {
        const pulse = 3.4 + Math.sin(game.nowMs * 0.012 + brick.col) * 1.1;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(rect.x + rect.w / 2, rect.y + rect.h / 2, pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(rect.x + rect.w / 2, rect.y + rect.h / 2, pulse + 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

function drawPaddle(ctx, game) {
  if (game.state === 'title') return;
  const width = paddleWidth(game.paddle, game.nowMs);
  const x = game.paddle.x;
  const y = game.paddle.y;
  ctx.save();
  ctx.shadowColor = '#00e5ff';
  ctx.shadowBlur = 16;
  const grad = ctx.createLinearGradient(x, y, x, y + PADDLE_H);
  grad.addColorStop(0, '#bffbff');
  grad.addColorStop(0.45, '#19c8e8');
  grad.addColorStop(1, '#0a6d99');
  ctx.fillStyle = grad;
  roundRect(ctx, x, y, width, PADDLE_H, 7);
  ctx.fill();
  ctx.restore();
  if (game.nowMs < game.paddle.laserUntil) {
    ctx.fillStyle = '#ff3d7f';
    ctx.fillRect(x + 5, y - 8, 6, 9);
    ctx.fillRect(x + width - 11, y - 8, 6, 9);
  }
}

function drawBalls(ctx, game) {
  for (const ball of game.balls) {
    ctx.save();
    for (let i = 0; i < ball.trail.length; i++) {
      const p = ball.trail[i];
      const f = (i + 1) / ball.trail.length;
      ctx.fillStyle = `rgba(0, 229, 255, ${(0.16 * f).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, ball.r * (0.4 + 0.6 * f), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 15;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawBolts(ctx, game) {
  ctx.save();
  ctx.fillStyle = '#ff5c9e';
  ctx.shadowColor = '#ff3d7f';
  ctx.shadowBlur = 8;
  for (const bolt of game.bolts) ctx.fillRect(bolt.x, bolt.y, bolt.w, bolt.h);
  ctx.restore();
}

function drawPowerups(ctx, game) {
  for (const drop of game.powerups) {
    const kind = POWERUP_KINDS[drop.kind];
    const bob = Math.sin(drop.spin) * 2;
    ctx.save();
    ctx.shadowColor = kind.color;
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#0b0620';
    roundRect(ctx, drop.x, drop.y + bob, drop.w, drop.h, 9);
    ctx.fill();
    ctx.strokeStyle = kind.color;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.font = 'bold 11px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = kind.color;
    ctx.fillText(kind.letter, drop.x + drop.w / 2, drop.y + bob + drop.h / 2 + 0.5);
    ctx.restore();
  }
}

function drawParticles(ctx, game) {
  for (const p of game.particles) {
    const f = 1 - p.age / p.life;
    ctx.fillStyle = p.color;
    ctx.globalAlpha = Math.max(0, f);
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

function drawFloatTexts(ctx, game) {
  for (const t of game.texts) {
    const f = 1 - t.age / t.life;
    ctx.save();
    ctx.globalAlpha = Math.max(0, f);
    ctx.font = 'bold 17px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, t.y);
    ctx.restore();
  }
}

function drawHud(ctx, game) {
  ctx.save();
  ctx.fillStyle = 'rgba(5, 2, 18, 0.88)';
  ctx.fillRect(0, 0, STAGE_W, HUD_H);
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.4)';
  ctx.beginPath();
  ctx.moveTo(0, HUD_H - 0.5);
  ctx.lineTo(STAGE_W, HUD_H - 0.5);
  ctx.stroke();
  ctx.restore();

  glowText(ctx, 'SCORE', 26, 22, { size: 13, color: '#8d84c9' });
  glowText(ctx, String(game.score).padStart(6, '0'), 26, 46, { size: 24, color: '#ffffff' });
  glowText(ctx, 'HI-SCORE', STAGE_W / 2, 22, { size: 13, color: '#8d84c9', align: 'center' });
  glowText(ctx, String(game.hiScore).padStart(6, '0'), STAGE_W / 2, 46, { size: 24, color: '#ffd23d', align: 'center' });
  glowText(ctx, 'WAVE', STAGE_W - 26, 22, { size: 13, color: '#8d84c9', align: 'right' });
  glowText(ctx, String(game.wave).padStart(2, '0'), STAGE_W - 26, 46, { size: 24, color: '#3dffc8', align: 'right' });

  // Lives, counted as spare paddles in the HUD band beside the score (the
  // top-right belongs to the wave number; the two must never overlap).
  glowText(ctx, 'LIVES', 150, 22, { size: 13, color: '#8d84c9' });
  for (let i = 0; i < Math.max(0, game.lives); i++) {
    const w = 24;
    const x = 150 + i * (w + 7);
    ctx.save();
    ctx.shadowColor = '#00e5ff';
    ctx.shadowBlur = 6;
    ctx.fillStyle = '#19c8e8';
    roundRect(ctx, x, 42, w, 6, 3);
    ctx.fill();
    ctx.restore();
  }

  const mult = game.comboMult();
  if (game.state === 'playing' && mult > 1) {
    glowText(ctx, `COMBO x${mult}`, STAGE_W / 2, 84, { size: 19, color: '#ff7a3d', align: 'center' });
  }
  const effects = [];
  if (game.nowMs < game.paddle.wideUntil) effects.push(`WIDE ${Math.ceil((game.paddle.wideUntil - game.nowMs) / 1000)}s`);
  if (game.nowMs < game.paddle.laserUntil) effects.push(`LASER ${Math.ceil((game.paddle.laserUntil - game.nowMs) / 1000)}s`);
  if (game.slowActive()) effects.push(`SLOW ${Math.ceil((game.slowUntil - game.nowMs) / 1000)}s`);
  if (effects.length > 0) {
    glowText(ctx, effects.join('  '), 26, 84, { size: 14, color: '#3db9ff' });
  }
  if (game.sound.muted) glowText(ctx, 'MUTED', STAGE_W - 26, 84, { size: 14, color: '#8d84c9', align: 'right' });
}

function veil(ctx, alpha) {
  ctx.fillStyle = `rgba(3, 1, 12, ${alpha})`;
  ctx.fillRect(0, HUD_H, STAGE_W, STAGE_H - HUD_H);
}

function drawOverlay(ctx, game) {
  if (game.paused) {
    veil(ctx, 0.55);
    glowText(ctx, 'PAUSED', STAGE_W / 2, STAGE_H / 2, { size: 44, color: '#ffffff', align: 'center' });
    return;
  }
  switch (game.state) {
    case 'title': {
      veil(ctx, 0.45);
      glowText(ctx, 'PRISM', STAGE_W / 2, 218, { size: 88, color: '#00e5ff', align: 'center', font: 'Arial, sans-serif', weight: '900' });
      glowText(ctx, 'BREAKER', STAGE_W / 2, 300, { size: 88, color: '#ff3d7f', align: 'center', font: 'Arial, sans-serif', weight: '900' });
      glowText(ctx, 'Shatter the wall. Chase the combo. Catch the capsules — if you dare.', STAGE_W / 2, 356, { size: 17, color: '#cfc8ff', align: 'center' });
      if (Math.floor(game.nowMs / 530) % 2 === 0) {
        glowText(ctx, 'CLICK OR PRESS SPACE TO START', STAGE_W / 2, 428, { size: 22, color: '#ffd23d', align: 'center' });
      }
      glowText(ctx, 'W WIDE · M MULTIBALL · S SLOW-MO · L LASERS · 1UP EXTRA LIFE', STAGE_W / 2, 486, { size: 15, color: '#8d84c9', align: 'center' });
      glowText(ctx, 'Bricks broken back-to-back raise your combo multiplier, up to x8.', STAGE_W / 2, 516, { size: 15, color: '#8d84c9', align: 'center' });
      glowText(ctx, 'White-core bricks explode. Grey bricks never break. Cracked bricks take two hits.', STAGE_W / 2, 546, { size: 15, color: '#8d84c9', align: 'center' });
      break;
    }
    case 'ready': {
      glowText(ctx, `WAVE ${game.wave}`, STAGE_W / 2, 330, { size: 52, color: '#ffffff', align: 'center' });
      glowText(ctx, 'SPACE OR CLICK TO LAUNCH', STAGE_W / 2, 382, { size: 19, color: '#ffd23d', align: 'center' });
      break;
    }
    case 'waveclear': {
      glowText(ctx, 'WAVE CLEARED!', STAGE_W / 2, 330, { size: 52, color: '#3dffc8', align: 'center' });
      break;
    }
    case 'gameover': {
      veil(ctx, 0.62);
      glowText(ctx, 'GAME OVER', STAGE_W / 2, 268, { size: 68, color: '#ff3d7f', align: 'center', font: 'Arial, sans-serif', weight: '900' });
      glowText(ctx, `FINAL SCORE ${game.score.toLocaleString('en-US')}`, STAGE_W / 2, 348, { size: 30, color: '#ffffff', align: 'center' });
      glowText(ctx, `YOU REACHED WAVE ${game.wave}`, STAGE_W / 2, 392, { size: 20, color: '#3dffc8', align: 'center' });
      if (game.score >= game.hiScore && game.score > 0) {
        glowText(ctx, 'NEW HI-SCORE!', STAGE_W / 2, 428, { size: 20, color: '#ffd23d', align: 'center' });
      }
      if (Math.floor(game.nowMs / 530) % 2 === 0) {
        glowText(ctx, 'PRESS SPACE TO PLAY AGAIN', STAGE_W / 2, 486, { size: 20, color: '#ffd23d', align: 'center' });
      }
      break;
    }
    default:
      break;
  }
}
