import { PLAYER, VIEW, PARTICLES } from '../config/gameConfig.js';
import { clamp, damp } from '../utils/math.js';
import { drawGlow, withAlpha } from '../utils/glow.js';

const DEG = Math.PI / 180;

// Pointer following time constant (~62 ms): the remaining distance decays
// exponentially with dt, so the ship feels glued to the cursor at any
// frame rate without teleporting or overshooting.
const POINTER_FOLLOW_RATE = 16;

export class Player {
  constructor(game) {
    this.game = game;
    this.image = game.shipImage;
    this.missiles = 0;
    this.engineAccumulator = 0;
    this.nozzleIndex = 0;
    this.resetLife();
  }

  get hasMissile() {
    return this.missiles > 0;
  }

  get minY() {
    return VIEW.height * PLAYER.minYRatio;
  }

  get maxY() {
    return VIEW.height - PLAYER.maxYOffset;
  }

  resetFull() {
    this.missiles = 0;
    this.resetLife();
  }

  resetLife() {
    this.x = VIEW.width / 2;
    this.y = VIEW.height - PLAYER.shipSize / 2 - 16;
    this.vx = 0;
    this.vy = 0;
    this.tilt = 0;
    this.alive = true;
    this.invulnerable = PLAYER.invulnerability;
    this.engineAccumulator = 0;
  }

  beginDeath() {
    this.alive = false;
    this.vx = 0;
    this.vy = 0;
  }

  respawn() {
    this.x = VIEW.width / 2;
    this.y = VIEW.height - PLAYER.shipSize / 2 - 16;
    this.vx = 0;
    this.vy = 0;
    this.tilt = 0;
    this.alive = true;
    this.invulnerable = PLAYER.invulnerability;
    this.engineAccumulator = 0;
  }

  /** Alive again at the entry point, keeping the current streak and missiles. */
  restoreAfterContinue() {
    const missiles = this.missiles;
    this.respawn();
    this.missiles = missiles;
  }

  update(dt, input) {
    if (!this.alive) return;

    if (this.invulnerable > 0) this.invulnerable = Math.max(0, this.invulnerable - dt);

    const dirX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const dirY = (input.downKey ? 1 : 0) - (input.up ? 1 : 0);

    const margin = PLAYER.shipSize / 2 + 2;
    const maxX = VIEW.width - margin;
    const pointer = input.pointerTargetInView?.();

    if (pointer && pointer.overCanvas) {
      // Mouse control: the ship tracks the cursor position directly,
      // clamped to the same bounds as keyboard movement.
      const targetX = clamp(pointer.x, margin, maxX);
      const targetY = clamp(pointer.y, this.minY, this.maxY);
      const follow = 1 - Math.exp(-POINTER_FOLLOW_RATE * dt);
      const nextX = this.x + (targetX - this.x) * follow;
      const nextY = this.y + (targetY - this.y) * follow;
      this.vx = (nextX - this.x) / dt;
      this.vy = (nextY - this.y) / dt;
      this.x = nextX;
      this.y = nextY;
    } else {
      this.vx = damp(this.vx, dirX * PLAYER.speedX, PLAYER.acceleration, dt);
      this.vy = damp(this.vy, dirY * PLAYER.speedY, PLAYER.acceleration, dt);

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      const clampedX = clamp(this.x, margin, maxX);
      if (clampedX !== this.x) this.vx = 0;
      this.x = clampedX;

      const clampedY = clamp(this.y, this.minY, this.maxY);
      if (clampedY !== this.y) this.vy = 0;
      this.y = clampedY;
    }

    const targetTilt = clamp(this.vx / PLAYER.speedX, -1, 1) * PLAYER.tiltMaxDeg * DEG;
    this.tilt = damp(this.tilt, targetTilt, PLAYER.tiltEase, dt);

    this._emitExhaust(dt, dirX);
  }

  _emitExhaust(dt, dirX) {
    const particles = this.game.particles;
    this.engineAccumulator += dt * PARTICLES.engineRate;
    const cos = Math.cos(this.tilt);
    const sin = Math.sin(this.tilt);
    const nozzles = [
      { x: -23, y: 34 },
      { x: 0, y: 40 },
      { x: 23, y: 34 },
    ];
    const drift = this.vx * -0.12 + dirX * 18;

    while (this.engineAccumulator >= 1) {
      this.engineAccumulator -= 1;
      const nozzle = nozzles[this.nozzleIndex % nozzles.length];
      this.nozzleIndex += 1;
      const px = this.x + nozzle.x * cos - nozzle.y * sin;
      const py = this.y + nozzle.x * sin + nozzle.y * cos;
      particles.engine(px, py, this.nozzleIndex % 7 === 0 ? '#ffd08a' : '#64d8ff', drift);
    }
  }

  render(ctx) {
    if (!this.alive) return;

    const blink = this.invulnerable > 0 && Math.floor(this.invulnerable * 11) % 2 === 0;
    const size = PLAYER.shipSize;
    const flicker = 0.75 + 0.25 * Math.sin(this.game.time * 22);

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.tilt);

    drawGlow(ctx, 0, 30, 52, '#3ba8ff', 0.55 * flicker);
    drawGlow(ctx, 0, 24, 26, '#9af6ff', 0.5 * flicker);

    if (this.image && this.image.complete && this.image.naturalWidth > 0) {
      ctx.globalAlpha = blink ? 0.4 : 1;
      ctx.drawImage(this.image, -size / 2, -size / 2, size, size);
      ctx.globalAlpha = 1;
    } else {
      this._renderFallback(ctx, size);
    }

    // animated afterburner glow on top of the sprite's own exhaust
    const flame = 0.4 + 0.3 * Math.sin(this.game.time * 28);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = withAlpha('#7fe8ff', flame * 0.5);
    ctx.beginPath();
    ctx.ellipse(0, size * 0.36, 8, 17 + Math.sin(this.game.time * 18) * 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = withAlpha('#fff3c4', flame * 0.5);
    ctx.beginPath();
    ctx.ellipse(0, size * 0.34, 3.5, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    ctx.restore();

    if (this.invulnerable > 0) {
      const pulse = 0.55 + 0.45 * Math.sin(this.game.time * 9);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = withAlpha('#7fe8ff', 0.35 + pulse * 0.3);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(this.x, this.y, 44 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = withAlpha('#b9f6ff', 0.18);
      ctx.beginPath();
      ctx.arc(this.x, this.y, 50 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  _renderFallback(ctx, size) {
    const s = size / 100;
    ctx.scale(s, s);
    drawGlow(ctx, 0, 22, 40, '#4fd6ff', 0.8);
    ctx.fillStyle = '#15213f';
    ctx.strokeStyle = '#9ff4ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -44);
    ctx.lineTo(13, -14);
    ctx.lineTo(46, 4);
    ctx.lineTo(30, 26);
    ctx.lineTo(10, 18);
    ctx.lineTo(0, 38);
    ctx.lineTo(-10, 18);
    ctx.lineTo(-30, 26);
    ctx.lineTo(-46, 4);
    ctx.lineTo(-13, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffb14f';
    ctx.beginPath();
    ctx.ellipse(0, 30, 8, 18, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}
