import { FORMATION, ENEMY_TYPES, VIEW } from '../config/gameConfig.js';
import { bezierAngle, clamp, cubicBezier, easeInOutCubic, lerp, rand } from '../utils/math.js';
import { drawGlow, withAlpha } from '../utils/glow.js';

/**
 * A single formation pilot. States:
 *  formation — locked to the moving grid
 *  dive      — following a cubic Bezier attack curve
 *  return    — re-entering from the top and easing back into its slot
 */
export class Enemy {
  constructor(level, typeId, col, row, id) {
    this.level = level;
    this.game = level.game;
    this.type = ENEMY_TYPES[typeId];
    this.typeId = typeId;
    this.col = col;
    this.row = row;
    this.id = id;

    const centerCol = (FORMATION.cols - 1) / 2;
    this.offsetX = (col - centerCol) * FORMATION.spacingX;
    this.offsetY = row * FORMATION.spacingY + Math.abs(col - centerCol) * FORMATION.arc;

    this.x = VIEW.width / 2 + this.offsetX;
    this.y = FORMATION.top + this.offsetY;
    this.angle = 0;
    this.state = 'formation';
    this.alive = true;
    this.hasMissile = false;
    this.flash = 0;

    this.diveT = 0;
    this.diveDuration = 1;
    this.path = null;
    this.hasFired = false;

    this.returnT = 0;
    this.returnDuration = 1.5;
    this.returnFrom = { x: this.x, y: this.y };
  }

  get radius() {
    return this.type.radius;
  }

  placeAtFormation(formation) {
    this.x = formation.x + this.offsetX;
    this.y = formation.y + this.offsetY;
    this.angle = 0;
  }

  startDive(path, duration) {
    this.state = 'dive';
    this.diveT = 0;
    this.diveDuration = duration;
    this.path = path;
    this.hasFired = false;
    this.flash = 0;
  }

  update(dt) {
    if (!this.alive) return;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 4);

    if (this.state === 'dive') {
      this.diveT += dt / this.diveDuration;
      const t = clamp(this.diveT, 0, 1);
      const { p0, p1, p2, p3 } = this.path;
      const position = cubicBezier(p0, p1, p2, p3, t);
      this.x = position.x;
      this.y = position.y;
      this.angle = bezierAngle(p0, p1, p2, p3, t);

      if (!this.hasFired && t > 0.42 && t < 0.75) {
        this.hasFired = true;
        if (Math.random() < 0.7) this.level.enemyDiveShot(this);
      }

      if (t >= 1) {
        this.state = 'return';
        this.returnT = 0;
        this.returnFrom = { x: rand(110, VIEW.width - 110), y: -90 };
        this.x = this.returnFrom.x;
        this.y = this.returnFrom.y;
        this.angle = 0;
      }
      return;
    }

    if (this.state === 'return') {
      this.returnT += dt / this.returnDuration;
      const target = this.level.slotPosition(this);
      const progress = easeInOutCubic(clamp(this.returnT, 0, 1));
      this.x = lerp(this.returnFrom.x, target.x, progress);
      this.y = lerp(this.returnFrom.y, target.y, progress);
      this.angle = 0;
      if (this.returnT >= 1) {
        this.state = 'formation';
        this.angle = 0;
      }
    }
  }

  render(ctx) {
    if (!this.alive) return;
    const type = this.type;
    const flash = this.flash;

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    ctx.scale(type.scale, type.scale);

    drawGlow(ctx, 0, 0, type.radius * 2.5, type.body, 0.26 + flash * 0.5);
    if (this.state !== 'formation') {
      drawGlow(ctx, 0, -18, 15, '#66c6ff', 0.55);
    }

    ctx.lineJoin = 'round';

    if (this.typeId === 'drone') this._drawDrone(ctx);
    else if (this.typeId === 'stinger') this._drawStinger(ctx);
    else this._drawCommander(ctx);

    if (flash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = flash * 0.65;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, type.radius * 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    ctx.restore();
  }

  _drawDrone(ctx) {
    const type = this.type;
    ctx.fillStyle = type.wing;
    ctx.strokeStyle = withAlpha(type.accent, 0.7);
    ctx.lineWidth = 1.3;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 4, -4);
      ctx.lineTo(side * 27, -16);
      ctx.lineTo(side * 23, 3);
      ctx.lineTo(side * 9, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = type.body;
    ctx.beginPath();
    ctx.moveTo(0, -19);
    ctx.lineTo(8, -4);
    ctx.lineTo(6, 10);
    ctx.lineTo(0, 22);
    ctx.lineTo(-6, 10);
    ctx.lineTo(-8, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(3, 9, 26, 0.55)';
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(4, 0);
    ctx.lineTo(3, 10);
    ctx.lineTo(-3, 10);
    ctx.lineTo(-4, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = type.core;
    ctx.beginPath();
    ctx.ellipse(0, 3, 3.2, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = withAlpha(type.accent, 0.8);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-8, -12);
    ctx.lineTo(-11, -21);
    ctx.moveTo(8, -12);
    ctx.lineTo(11, -21);
    ctx.stroke();
  }

  _drawStinger(ctx) {
    const type = this.type;
    ctx.fillStyle = type.wing;
    ctx.strokeStyle = withAlpha(type.accent, 0.7);
    ctx.lineWidth = 1.4;

    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 3, -3);
      ctx.lineTo(side * 29, -15);
      ctx.lineTo(side * 26, 4);
      ctx.lineTo(side * 9, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(side * 10, 6);
      ctx.lineTo(side * 16, 17);
      ctx.lineTo(side * 6, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = type.body;
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(7, -5);
    ctx.lineTo(5, 12);
    ctx.lineTo(0, 25);
    ctx.lineTo(-5, 12);
    ctx.lineTo(-7, -5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(10, 3, 26, 0.55)';
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(3.5, -2);
    ctx.lineTo(0, 14);
    ctx.lineTo(-3.5, -2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = type.core;
    ctx.beginPath();
    ctx.ellipse(0, 1, 2.8, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    drawGlow(ctx, 0, 1, 9, type.core, 0.5);
  }

  _drawCommander(ctx) {
    const type = this.type;

    for (const side of [-1, 1]) {
      ctx.fillStyle = type.wing;
      ctx.strokeStyle = withAlpha(type.accent, 0.8);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(side * 3, -5);
      ctx.lineTo(side * 33, -19);
      ctx.lineTo(side * 29, 5);
      ctx.lineTo(side * 11, 13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = withAlpha(type.body, 0.92);
      ctx.beginPath();
      ctx.moveTo(side * 9, -8);
      ctx.lineTo(side * 18, -27);
      ctx.lineTo(side * 21, -6);
      ctx.lineTo(side * 11, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = type.body;
    ctx.beginPath();
    ctx.moveTo(0, -26);
    ctx.lineTo(9, -7);
    ctx.lineTo(8, 11);
    ctx.lineTo(0, 28);
    ctx.lineTo(-8, 11);
    ctx.lineTo(-9, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = withAlpha('#5a1a10', 0.55);
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(4, -2);
    ctx.lineTo(0, 16);
    ctx.lineTo(-4, -2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = type.core;
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.6, 6.6, 0, 0, Math.PI * 2);
    ctx.fill();
    drawGlow(ctx, 0, 0, 12, type.core, 0.55);

    ctx.fillStyle = withAlpha('#ff8b5c', 0.9);
    ctx.beginPath();
    ctx.arc(0, 13, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
}
