import { PARTICLES } from '../config/gameConfig.js';
import { rand } from '../utils/math.js';
import { withAlpha } from '../utils/glow.js';

/**
 * Fixed-size particle pool. Objects are reused, never allocated per frame.
 * All sprites are additive so explosions bloom against the dark field.
 */
export class ParticleSystem {
  constructor(max = PARTICLES.max) {
    this.particles = Array.from({ length: max }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 2,
      color: '#ffffff',
      gravity: 0,
      drag: 1,
      streak: false,
    }));
    this.cursor = 0;

    this.rings = Array.from({ length: PARTICLES.maxRings }, () => ({
      active: false,
      x: 0,
      y: 0,
      radius: 0,
      maxRadius: 100,
      life: 0,
      maxLife: 0.5,
      width: 3,
      color: '#ffffff',
    }));
    this.ringCursor = 0;
  }

  _acquire() {
    const total = this.particles.length;
    for (let i = 0; i < total; i += 1) {
      const index = (this.cursor + i) % total;
      if (!this.particles[index].active) {
        this.cursor = (index + 1) % total;
        return this.particles[index];
      }
    }
    return null;
  }

  spawn({ x, y, vx = 0, vy = 0, life = 0.6, size = 2, color = '#ffffff', gravity = 0, drag = 1, streak = false }) {
    const particle = this._acquire();
    if (!particle) return null;
    particle.active = true;
    particle.x = x;
    particle.y = y;
    particle.vx = vx;
    particle.vy = vy;
    particle.life = life;
    particle.maxLife = life;
    particle.size = size;
    particle.color = color;
    particle.gravity = gravity;
    particle.drag = drag;
    particle.streak = streak;
    return particle;
  }

  engine(x, y, color, driftX = 0) {
    this.spawn({
      x: x + rand(-2.5, 2.5),
      y: y + rand(-2, 2),
      vx: driftX + rand(-16, 16),
      vy: rand(70, 190),
      life: rand(0.18, 0.42),
      size: rand(1.4, 3.2),
      color,
      drag: 0.96,
      streak: true,
    });
  }

  muzzle(x, y, color) {
    for (let i = 0; i < 4; i += 1) {
      this.spawn({
        x,
        y,
        vx: rand(-45, 45),
        vy: rand(-130, -40),
        life: rand(0.08, 0.18),
        size: rand(1.5, 3),
        color,
      });
    }
  }

  burst(x, y, { color = '#8fe9ff', count = 14, power = 240, life = 0.6, size = 2.4, gravity = 0 } = {}) {
    for (let i = 0; i < count; i += 1) {
      const angle = rand(0, Math.PI * 2);
      const speed = rand(power * 0.25, power);
      this.spawn({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: rand(life * 0.5, life),
        size: rand(size * 0.5, size),
        color,
        gravity,
        drag: 0.97,
        streak: speed > 180,
      });
    }
  }

  explosion(x, y, color = '#ffcf6b', power = 300, count = PARTICLES.explosionCount) {
    this.spawn({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0.22,
      size: 22,
      color: '#ffffff',
    });
    this.burst(x, y, { color, count, power, life: 0.7, size: 3.2 });
    this.burst(x, y, { color: '#ffffff', count: Math.round(count * 0.4), power: power * 0.55, life: 0.32, size: 1.8 });
  }

  ring(x, y, { color = '#7fe8ff', maxRadius = 110, duration = 0.55, width = 3 } = {}) {
    const total = this.rings.length;
    for (let i = 0; i < total; i += 1) {
      const index = (this.ringCursor + i) % total;
      const ring = this.rings[index];
      if (!ring.active) {
        this.ringCursor = (index + 1) % total;
        ring.active = true;
        ring.x = x;
        ring.y = y;
        ring.radius = maxRadius * 0.08;
        ring.maxRadius = maxRadius;
        ring.life = duration;
        ring.maxLife = duration;
        ring.width = width;
        ring.color = color;
        return;
      }
    }
  }

  update(dt) {
    for (const particle of this.particles) {
      if (!particle.active) continue;
      particle.life -= dt;
      if (particle.life <= 0) {
        particle.active = false;
        continue;
      }
      particle.vy += particle.gravity * dt;
      const dragFactor = Math.pow(particle.drag, dt * 60);
      particle.vx *= dragFactor;
      particle.vy *= dragFactor;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
    }

    for (const ring of this.rings) {
      if (!ring.active) continue;
      ring.life -= dt;
      if (ring.life <= 0) {
        ring.active = false;
        continue;
      }
      const progress = 1 - ring.life / ring.maxLife;
      ring.radius = ring.maxRadius * (0.08 + 0.92 * progress);
    }
  }

  render(ctx) {
    const previousComposite = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'lighter';

    for (const particle of this.particles) {
      if (!particle.active) continue;
      const progress = particle.life / particle.maxLife;
      const alpha = Math.min(1, progress * 1.8);
      const size = particle.size * (0.45 + progress * 0.55);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = particle.color;
      ctx.fillStyle = particle.color;

      if (particle.streak) {
        const speed = Math.hypot(particle.vx, particle.vy);
        const length = Math.min(18, 3 + speed * 0.025);
        const nx = speed > 0 ? particle.vx / speed : 0;
        const ny = speed > 0 ? particle.vy / speed : 1;
        ctx.lineWidth = Math.max(1, size * 0.8);
        ctx.beginPath();
        ctx.moveTo(particle.x, particle.y);
        ctx.lineTo(particle.x - nx * length, particle.y - ny * length);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, size, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (const ring of this.rings) {
      if (!ring.active) continue;
      const progress = ring.life / ring.maxLife;
      ctx.globalAlpha = Math.max(0, progress) * 0.8;
      ctx.strokeStyle = withAlpha(ring.color, 0.9);
      ctx.lineWidth = Math.max(0.6, ring.width * progress);
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = previousComposite;
  }

  clear() {
    for (const particle of this.particles) particle.active = false;
    for (const ring of this.rings) ring.active = false;
  }
}
