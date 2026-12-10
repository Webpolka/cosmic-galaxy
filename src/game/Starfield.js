import { rand } from '../utils/math.js';
import { drawGlow, withAlpha } from '../utils/glow.js';

const LAYERS = [
  { count: 84, speed: 12, minSize: 0.5, maxSize: 1.0, alpha: 0.32, depth: 0.25 },
  { count: 58, speed: 34, minSize: 0.8, maxSize: 1.4, alpha: 0.62, depth: 0.55 },
  { count: 26, speed: 68, minSize: 1.2, maxSize: 2.2, alpha: 0.96, depth: 1 },
];

const STAR_TINTS = ['#dff6ff', '#a9d4ff', '#ffffff', '#ffe9c7', '#c9b6ff'];

/**
 * Parallax starfield with baked nebula clouds.
 * Stars wrap at the edges and never allocate during the render loop.
 */
export class Starfield {
  constructor(width, height, { density = 1 } = {}) {
    this.width = width;
    this.height = height;
    this.time = rand(0, 40);
    this.stars = [];
    this.nebula = this._createNebula();
    this.backgroundGradient = null;
    this._build(density);
  }

  _build(density) {
    this.stars.length = 0;
    for (const layer of LAYERS) {
      const count = Math.round(layer.count * density);
      for (let i = 0; i < count; i += 1) {
        this.stars.push({
          x: rand(0, this.width),
          y: rand(0, this.height),
          size: rand(layer.minSize, layer.maxSize),
          speed: layer.speed * rand(0.75, 1.3),
          alpha: layer.alpha * rand(0.6, 1),
          depth: layer.depth,
          twinkle: rand(0, Math.PI * 2),
          color: STAR_TINTS[Math.floor(Math.random() * STAR_TINTS.length)],
          bright: layer.depth === 1 && Math.random() < 0.35,
        });
      }
    }
  }

  _createNebula() {
    const canvas = document.createElement('canvas');
    canvas.width = this.width;
    canvas.height = this.height;
    const ctx = canvas.getContext('2d');
    const blobs = [
      { x: 0.16, y: 0.18, r: 0.46, color: '56, 102, 255', alpha: 0.15 },
      { x: 0.78, y: 0.12, r: 0.4, color: '136, 72, 235', alpha: 0.14 },
      { x: 0.62, y: 0.34, r: 0.34, color: '255, 86, 180', alpha: 0.06 },
      { x: 0.28, y: 0.62, r: 0.4, color: '22, 126, 200', alpha: 0.09 },
      { x: 0.88, y: 0.78, r: 0.46, color: '74, 54, 190', alpha: 0.1 },
      { x: 0.5, y: 0.04, r: 0.3, color: '170, 220, 255', alpha: 0.07 },
    ];

    ctx.globalCompositeOperation = 'lighter';
    for (const blob of blobs) {
      const cx = blob.x * this.width;
      const cy = blob.y * this.height;
      const radius = blob.r * Math.max(this.width, this.height) * 0.7;
      const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      gradient.addColorStop(0, `rgba(${blob.color}, ${blob.alpha})`);
      gradient.addColorStop(0.45, `rgba(${blob.color}, ${blob.alpha * 0.45})`);
      gradient.addColorStop(1, `rgba(${blob.color}, 0)`);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    return canvas;
  }

  update(dt, driftX = 0, driftY = 0) {
    this.time += dt;
    for (const star of this.stars) {
      star.y += (star.speed + driftY * star.depth) * dt;
      star.x -= driftX * star.depth * dt * 0.045;
      if (star.y > this.height + 4) {
        star.y -= this.height + 8;
        star.x = rand(0, this.width);
      } else if (star.y < -4) {
        star.y += this.height + 8;
      }
      if (star.x < -4) star.x += this.width + 8;
      if (star.x > this.width + 4) star.x -= this.width + 8;
    }
  }

  render(ctx) {
    if (!this.backgroundGradient) {
      const gradient = ctx.createLinearGradient(0, 0, 0, this.height);
      gradient.addColorStop(0, '#040917');
      gradient.addColorStop(0.42, '#050c1e');
      gradient.addColorStop(1, '#01030b');
      this.backgroundGradient = gradient;
    }

    ctx.fillStyle = this.backgroundGradient;
    ctx.fillRect(0, 0, this.width, this.height);

    const nebulaX = Math.sin(this.time * 0.012) * 26;
    const nebulaY = Math.cos(this.time * 0.009) * 14;
    ctx.globalAlpha = 0.9;
    ctx.drawImage(this.nebula, nebulaX, nebulaY, this.width + Math.abs(nebulaX) * 2, this.height + 24);
    ctx.globalAlpha = 1;

    for (const star of this.stars) {
      const twinkle = 0.72 + 0.28 * Math.sin(this.time * 1.6 + star.twinkle);
      const alpha = star.alpha * twinkle;
      if (star.bright) {
        drawGlow(ctx, star.x, star.y, star.size * 7, star.color, alpha * 0.55);
      }
      ctx.globalAlpha = alpha;
      ctx.fillStyle = star.color;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // subtle top haze keeps the HUD edge readable
    const haze = ctx.createLinearGradient(0, 0, 0, 150);
    haze.addColorStop(0, withAlpha('#081a3a', 0.4));
    haze.addColorStop(1, withAlpha('#081a3a', 0));
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, this.width, 150);
  }
}
