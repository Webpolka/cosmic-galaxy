import { PLAYER } from '../config/gameConfig.js';
import { formatNumber } from '../utils/math.js';

/**
 * DOM HUD. Values are diffed so the game loop never writes unchanged text.
 * The HUD lives outside the canvas, so it never covers the playfield.
 */
export class HUD {
  constructor({ i18n }) {
    this.i18n = i18n;
    this.scoreEl = document.getElementById('hud-score');
    this.bestEl = document.getElementById('hud-best');
    this.levelEl = document.getElementById('hud-level');
    this.livesEl = document.getElementById('lives-icons');
    this.modeEl = document.getElementById('fire-mode');
    this.modeNameEl = document.getElementById('fire-mode-name');
    this.missileEl = document.getElementById('hud-missile');
    this.missileStockEl = document.getElementById('hud-missile-stock');
    this.missileIcons = this.missileStockEl ? [...this.missileStockEl.querySelectorAll('.missile-icon')] : [];

    this.best = 0;
    this.last = {};
    this.scoreBumpTimeout = 0;
  }

  setBest(value) {
    this.best = Math.max(0, Math.floor(value || 0));
    this.bestEl.textContent = formatNumber(this.best, this.i18n.lang);
  }

  refreshLang() {
    this.last = {};
    this.setBest(this.best);
  }

  update({ score, lives, level, mode, modeKey, missiles = 0, maxMissiles = 2 }) {
    if (score !== this.last.score) {
      const increased = typeof this.last.score === 'number' && score > this.last.score;
      this.scoreEl.textContent = formatNumber(score, this.i18n.lang);
      if (increased) {
        this.scoreEl.classList.remove('is-bumped');
        void this.scoreEl.offsetWidth;
        this.scoreEl.classList.add('is-bumped');
      }
      this.last.score = score;
    }

    if (level !== this.last.level) {
      this.levelEl.textContent = String(level);
      this.levelEl.classList.remove('is-bumped');
      void this.levelEl.offsetWidth;
      this.levelEl.classList.add('is-bumped');
      this.last.level = level;
    }

    if (lives !== this.last.lives) {
      const gained = typeof this.last.lives === 'number' && lives > this.last.lives;
      this._renderLives(lives, gained);
      this.last.lives = lives;
    }

    if (modeKey !== this.last.modeKey) {
      this.modeEl.dataset.mode = String(mode);
      this.modeNameEl.textContent = this.i18n.t(modeKey);
      this.last.modeKey = modeKey;
    } else if (mode !== this.last.mode) {
      this.modeEl.dataset.mode = String(mode);
    }
    this.last.mode = mode;

    const stock = Math.min(this.missileIcons.length, Math.max(0, missiles));
    if (stock !== this.last.missiles) {
      this.missileIcons.forEach((icon, index) => {
        icon.classList.toggle('is-filled', index < stock);
      });
      this.missileEl.classList.toggle('is-ready', stock > 0);
      this.missileStockEl?.setAttribute('aria-label', `Missiles: ${stock}/${maxMissiles}`);
      this.last.missiles = stock;
    }
  }

  _renderLives(lives, gained) {
    const total = Math.max(0, Math.min(PLAYER.maxLives, lives));
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < total; i += 1) {
      const img = document.createElement('img');
      img.src = `${import.meta.env.BASE_URL}icons/android-chrome-512x512.png`;
      img.alt = '';
      img.setAttribute('class', `life-ship${gained && i === total - 1 ? ' is-gained' : ''}`);
      img.setAttribute('aria-hidden', 'true');
      img.draggable = false;
      fragment.appendChild(img);
    }
    this.livesEl.replaceChildren(fragment);
    this.livesEl.setAttribute('aria-label', String(lives));
  }

  reset() {
    this.last = {};
    this.scoreEl.textContent = '0';
    this.levelEl.textContent = '1';
    this.livesEl.replaceChildren();
  }
}
