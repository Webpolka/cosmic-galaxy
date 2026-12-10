import { Starfield } from '../game/Starfield.js';

/** Slowly drifting starfield behind menus and the game-over screen. */
export class AmbientBackground {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.starfield = null;
    this.active = false;
    this.rafId = 0;
    this.lastTime = 0;
    this.width = 0;
    this.height = 0;

    this._loop = this._loop.bind(this);
    this._resize = this._resize.bind(this);
    window.addEventListener('resize', this._resize);
    this._resize();
  }

  _resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = width;
    this.height = height;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.starfield = new Starfield(width, height, { density: 1.15 });
    if (this.active) {
      this.starfield.render(this.ctx);
    }
  }

  setActive(active) {
    if (active === this.active) return;
    this.active = active;
    if (active) {
      this.lastTime = 0;
      cancelAnimationFrame(this.rafId);
      this.rafId = requestAnimationFrame(this._loop);
    } else {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  _loop(timestamp) {
    if (!this.active) return;
    const dt = this.lastTime > 0 ? Math.min(0.05, (timestamp - this.lastTime) / 1000) : 0;
    this.lastTime = timestamp;
    this.starfield.update(dt, 0, 4);
    this.starfield.render(this.ctx);
    this.rafId = requestAnimationFrame(this._loop);
  }

  destroy() {
    this.setActive(false);
    window.removeEventListener('resize', this._resize);
  }
}
