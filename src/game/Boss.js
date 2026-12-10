import { BOSS, VIEW } from '../config/gameConfig.js';
import { clamp, easeOutCubic, rand } from '../utils/math.js';
import { drawGlow, withAlpha } from '../utils/glow.js';

/**
 * The five boss archetypes, reused in order every five levels.
 * Each one brings its own silhouette, palette and firing pattern.
 * `hitRx`/`hitRy` are fractions of the drawn radius used for the hit ellipse.
 */
export const BOSS_TYPES = Object.freeze([
  {
    id: 'dreadnought',
    name: 'DREADNOUGHT',
    radius: 128,
    hitRx: 0.94,
    hitRy: 0.68,
    body: '#9db6f2',
    wing: '#2a4a9c',
    accent: '#7fd8ff',
    core: '#eafcff',
    bullet: '#ff9a5c',
    glow: 'rgba(110, 170, 255, 0.5)',
  },
  {
    id: 'saucer',
    name: 'ARC SAUCER',
    radius: 122,
    hitRx: 0.98,
    hitRy: 0.5,
    body: '#c8b6ff',
    wing: '#4a2c8f',
    accent: '#d8a8ff',
    core: '#fff0ff',
    bullet: '#d98bff',
    glow: 'rgba(190, 130, 255, 0.5)',
  },
  {
    id: 'cruiser',
    name: 'VOID CRUISER',
    radius: 132,
    hitRx: 0.88,
    hitRy: 0.82,
    body: '#b9f0e2',
    wing: '#1d6b64',
    accent: '#66ffd8',
    core: '#eafff9',
    bullet: '#66ffc8',
    glow: 'rgba(90, 255, 210, 0.45)',
  },
  {
    id: 'biomech',
    name: 'HIVE LEVIATHAN',
    radius: 126,
    hitRx: 0.98,
    hitRy: 0.72,
    body: '#ffc4b8',
    wing: '#7a2538',
    accent: '#ff8fa6',
    core: '#fff0e6',
    bullet: '#ff7d8f',
    glow: 'rgba(255, 120, 150, 0.45)',
  },
  {
    id: 'interceptor',
    name: 'WARLORD',
    radius: 124,
    hitRx: 0.98,
    hitRy: 0.72,
    body: '#ffe2a8',
    wing: '#8a5416',
    accent: '#ffd06a',
    core: '#fffaf0',
    bullet: '#ffc247',
    glow: 'rgba(255, 200, 100, 0.5)',
  },
]);

/** Base speed/radius for every projectile kind. Patterns may override either. */
const VARIANTS = Object.freeze({
  plasma: { speed: 1, radius: 7.2 },
  dart: { speed: 1.35, radius: 5.4 },
  fan: { speed: 0.8, radius: 8.6 },
  rail: { speed: 1.2, radius: 5.6 },
  orb: { speed: 0.58, radius: 16 },
});

/* -------------------------------- patterns -------------------------------- */
/*
 * Every attack is a readable multi-stage routine. Heavy routines are followed
 * by a longer pause so the player always gets a breath between big volleys.
 */

const DREADNOUGHT = [
  {
    heavy: true,
    run(b, extra) {
      const [left, right, center] = b._mounts();
      for (const gun of [left, right]) {
        b._queueBurst(3, 0.16, () => {
          const angle = b._aimAt(gun.x, gun.y, 0.04);
          b._parallel(gun.x, gun.y, 2 + Math.floor(extra / 2), 16, angle, { variant: 'dart' });
        });
      }
      b._schedule(0.34, () => {
        b._telegraph(center.x, center.y + 18);
        b._fire(center.x, center.y, b._aimAt(center.x, center.y), { variant: 'orb', accelY: 190 });
      });
    },
  },
  {
    run(b, extra) {
      const [left, right, center] = b._mounts();
      b._queueBurst(2, 0.45, (wave) => {
        b._fan(center.x, center.y, 9 + extra + wave * 2, 1.15, { variant: 'fan' });
        for (const gun of [left, right]) {
          b._fire(gun.x, gun.y, b._aimAt(gun.x, gun.y, 0.06));
        }
      });
    },
  },
  {
    run(b, extra) {
      const rows = 2 + (b.enraged || extra >= 4 ? 1 : 0);
      for (let row = 0; row < rows; row += 1) {
        b._schedule(row * 0.55, () => b._wall(13 + extra, { gap: 2 }));
      }
    },
  },
  {
    run(b) {
      const [left, right, center] = b._mounts();
      for (let i = 0; i < 2; i += 1) {
        b._schedule(i * 0.32, () => {
          b._telegraph(center.x, center.y + 22, b.type.accent, 28);
          b._fire(center.x, center.y, Math.PI / 2 + rand(-0.5, 0.5), {
            variant: 'orb',
            accelY: 210,
          });
        });
      }
      b._queueBurst(4, 0.2, () => {
        for (const gun of [left, right]) {
          b._fire(gun.x, gun.y, b._aimAt(gun.x, gun.y, 0.08));
        }
      });
    },
  },
  {
    heavy: true,
    run(b, extra) {
      const [left, right] = b._mounts();
      b._queueBurst(3, 0.2, (i) => {
        const outward = i % 2 === 0 ? 0.26 : 0.48;
        b._parallel(left.x, left.y, 3, 18, Math.PI / 2 - outward, { variant: 'rail' });
        b._parallel(right.x, right.y, 3, 18, Math.PI / 2 + outward, { variant: 'rail' });
      });
      b._schedule(0.7, () => {
        b._fan(b.x, b.y + b.visualRadius * 0.5, 8 + extra, 0.9, { variant: 'fan' });
      });
    },
  },
];

const SAUCER = [
  {
    heavy: true,
    run(b, extra) {
      const center = b._mounts()[2];
      const shots = 10 + extra;
      const turn = Math.PI * 0.75;
      b._queueBurst(shots, 0.075, (i) => {
        const t = shots === 1 ? 0 : i / (shots - 1);
        const angle = Math.PI * 0.12 + turn * t;
        b._fire(center.x, center.y, angle, { variant: 'plasma' });
        b._fire(center.x, center.y, Math.PI - angle, { variant: 'plasma' });
      });
    },
  },
  {
    run(b, extra) {
      const center = b._mounts()[2];
      b._queueBurst(2 + Math.floor(extra / 2), 0.2, () => {
        const angle = b._aimAt(center.x, center.y, 0.04);
        b._telegraph(center.x, center.y + 14, b.type.accent, 22);
        b._fire(center.x, center.y, angle, { variant: 'orb', accelY: 170 });
        for (const side of [-1, 1]) {
          b._fire(center.x + side * 26, center.y, angle + side * 0.16, { variant: 'dart' });
        }
      });
    },
  },
  {
    heavy: true,
    run(b, extra) {
      const center = b._mounts()[2];
      b._queueBurst(2, 0.42, (wave) => {
        b._arc(center.x, center.y, 14 + extra + wave * 2, Math.PI * 0.1, Math.PI * 0.9, {
          variant: 'fan',
        });
      });
    },
  },
  {
    run(b, extra) {
      const [left, right] = b._mounts();
      b._queueBurst(3, 0.3, () => {
        const base = b._aimAt(b.x, b.y, 0.04);
        b._fan(left.x, left.y, 4 + Math.floor(extra / 2), 0.6, {
          variant: 'dart',
          base: base + 0.16,
        });
        b._fan(right.x, right.y, 4 + Math.floor(extra / 2), 0.6, {
          variant: 'dart',
          base: base - 0.16,
        });
      });
    },
  },
  {
    run(b, extra) {
      const [left, right] = b._mounts();
      b._queueBurst(10 + extra, 0.09, (i) => {
        const gun = i % 2 ? left : right;
        b._fire(gun.x, gun.y, b._aimAt(gun.x, gun.y, 0.055), { variant: 'dart' });
      });
    },
  },
];

const CRUISER = [
  {
    heavy: true,
    run(b, extra) {
      const center = b._mounts()[2];
      b._queueBurst(2 + Math.floor(extra / 3), 0.22, () => {
        const angle = b._aimAt(center.x, center.y, 0.02);
        b._parallel(center.x, center.y, 4 + Math.floor(extra / 2), 22, angle, {
          variant: 'rail',
        });
        b._fire(center.x, center.y, angle, { variant: 'orb', accelY: 150 });
      });
    },
  },
  {
    run(b, extra) {
      const [left, right, center] = b._mounts();
      const guns = [left, center, right];
      const shots = 3 + Math.floor(extra / 2) + (b.enraged ? 2 : 0);
      for (let i = 0; i < shots; i += 1) {
        b._schedule(i * 0.16, () => {
          const gun = guns[i % guns.length];
          b._fire(gun.x, gun.y, b._aimAt(gun.x, gun.y, 0.05), { variant: 'dart' });
        });
      }
    },
  },
  {
    run(b, extra) {
      const [left, right] = b._mounts();
      b._queueBurst(2, 0.4, () => {
        b._arc(left.x, left.y, 6 + extra, Math.PI * 0.15, Math.PI * 0.6, { variant: 'fan' });
        b._arc(right.x, right.y, 6 + extra, Math.PI * 0.4, Math.PI * 0.85, { variant: 'fan' });
      });
    },
  },
  {
    run(b, extra) {
      const [left, right, center] = b._mounts();
      b._schedule(0.25, () => {
        b._telegraph(center.x, center.y + 24, b.type.accent, 30);
        b._fire(center.x, center.y, b._aimAt(center.x, center.y), {
          variant: 'orb',
          accelY: 230,
        });
      });
      b._queueBurst(3, 0.24, () => {
        for (const gun of [left, right]) {
          b._fire(gun.x, gun.y, b._aimAt(gun.x, gun.y, 0.1));
        }
      });
    },
  },
  {
    run(b, extra) {
      const center = b._mounts()[2];
      b._queueBurst(3, 0.16, () => {
        b._wall(11 + extra, { gap: 1, y: center.y, variant: 'rail' });
      });
    },
  },
];

const BIOMECH = [
  {
    run(b, extra) {
      for (const gun of b._mounts()) {
        b._queueBurst(3 + Math.floor(extra / 2), 0.15, () => {
          b._fire(gun.x, gun.y, b._aimAt(gun.x, gun.y, 0.07), { variant: 'dart' });
        });
      }
    },
  },
  {
    run(b, extra) {
      const nodes = b._mounts();
      for (const gun of nodes) {
        b._fire(gun.x, gun.y, b._aimAt(gun.x, gun.y, 0.04), { variant: 'orb', accelY: 200 });
      }
      b._queueBurst(3, 0.26, () => {
        for (const gun of nodes) {
          b._fire(gun.x, gun.y, b._aimAt(gun.x, gun.y, 0.1));
        }
      });
    },
  },
  {
    heavy: true,
    run(b, extra) {
      const center = b._mounts()[2];
      b._queueBurst(3, 0.36, (wave) => {
        b._fan(center.x, center.y, Math.max(6, 11 + extra - wave * 2), 1.2, { variant: 'fan' });
      });
    },
  },
  {
    run(b, extra) {
      const [left, right, center] = b._mounts();
      b._queueBurst(12 + extra, 0.1, (i) => {
        const gun = i % 2 ? left : right;
        const angle = b._aimAt(gun.x, gun.y, 0.03) + (i % 2 ? 0.15 : -0.15);
        b._fire(gun.x, gun.y, angle, { variant: 'plasma' });
      });
      b._schedule(0.4, () => {
        b._fire(center.x, center.y, b._aimAt(center.x, center.y), { variant: 'orb', accelY: 180 });
      });
    },
  },
  {
    run(b, extra) {
      const center = b._mounts()[2];
      b._queueBurst(2, 0.5, () => {
        b._wall(12 + extra, { gap: 3, variant: 'fan', y: center.y });
      });
    },
  },
];

const INTERCEPTOR = [
  {
    heavy: true,
    run(b, extra) {
      const [left, right] = b._mounts();
      for (const gun of [left, right]) {
        b._queueBurst(4, 0.13, () => {
          b._parallel(gun.x, gun.y, 2 + Math.floor(extra / 2), 15, b._aimAt(gun.x, gun.y, 0.03), {
            variant: 'dart',
          });
        });
      }
      b._schedule(0.5, () => {
        b._fan(b.x, b.y + b.visualRadius * 0.4, 7 + extra, 0.8, { variant: 'fan' });
      });
    },
  },
  {
    run(b, extra) {
      const [left, right] = b._mounts();
      b._queueBurst(3, 0.28, () => {
        const base = b._aimAt(b.x, b.y, 0.03);
        b._fan(left.x, left.y, 5 + Math.floor(extra / 2), 0.55, {
          variant: 'plasma',
          base: base + 0.2,
        });
        b._fan(right.x, right.y, 5 + Math.floor(extra / 2), 0.55, {
          variant: 'plasma',
          base: base - 0.2,
        });
      });
    },
  },
  {
    run(b, extra) {
      const [left, right] = b._mounts();
      b._queueBurst(10 + extra, 0.085, (i) => {
        const gun = i % 2 ? left : right;
        b._fire(gun.x, gun.y, b._aimAt(gun.x, gun.y, 0.045), { variant: 'dart' });
      });
    },
  },
  {
    heavy: true,
    run(b, extra) {
      const [left, right, center] = b._mounts();
      b._queueBurst(2, 0.35, () => {
        b._arc(center.x, center.y, 12 + extra, Math.PI * 0.12, Math.PI * 0.88, { variant: 'fan' });
      });
      b._schedule(0.7, () => {
        for (const gun of [left, right]) {
          b._parallel(gun.x, gun.y, 3, 20, Math.PI / 2, { variant: 'rail' });
        }
      });
    },
  },
  {
    run(b, extra) {
      const center = b._mounts()[2];
      b._queueBurst(3, 0.3, () => {
        for (let i = -1; i <= 1; i += 1) {
          b._fire(center.x + i * 26, center.y, Math.PI / 2 + i * 0.18, { variant: 'dart' });
        }
        b._wall(10 + extra, { gap: 2 });
      });
    },
  },
];

const ATTACKS = Object.freeze({
  dreadnought: DREADNOUGHT,
  saucer: SAUCER,
  cruiser: CRUISER,
  biomech: BIOMECH,
  interceptor: INTERCEPTOR,
});

export class Boss {
  constructor(game, levelNumber) {
    this.game = game;
    this.levelNumber = levelNumber;
    this.typeIndex = (levelNumber - 1) % BOSS_TYPES.length;
    this.type = BOSS_TYPES[this.typeIndex];
    this.cycle = Math.floor((levelNumber - 1) / BOSS_TYPES.length);

    this.energyMax = BOSS.energyBase + (levelNumber - 1) * BOSS.energyStep;
    this.energy = this.energyMax;
    this.reward = BOSS.rewardBase + (levelNumber - 1) * BOSS.rewardStep;

    this.radius = this.type.radius;
    this.size = BOSS.sizeScale;
    this.visualRadius = this.radius * this.size;
    this.hitRx = this.visualRadius * this.type.hitRx;
    this.hitRy = this.visualRadius * this.type.hitRy;
    this.hitRadius = Math.max(this.hitRx, this.hitRy);

    this.x = VIEW.width / 2;
    this.y = BOSS.entranceStartY;
    this.state = 'entering';
    this.entranceT = 0;
    this.hoverY = BOSS.hoverY;
    this.swayPhase = rand(0, Math.PI * 2);
    this.swayPhase2 = rand(0, Math.PI * 2);
    // Phase of the sway sine, advanced by dt every frame. Integrating the
    // phase (instead of deriving it from absolute time) keeps the position
    // continuous when the sway speed changes, e.g. on entering enrage.
    this.swayAngle = 0;
    this.enrageBlend = 0;
    this.enragedActive = false;
    this.time = 0;
    this.flash = 0;
    this.dead = false;
    this.pending = [];

    this.updateDifficulty(levelNumber);
    this.attackIndex = 0;
    this.fireTimer = 1.1;
  }

  updateDifficulty(levelNumber) {
    const tier = levelNumber - 1;
    const lap = Math.floor(tier / BOSS.lapLength); // 0 = levels 1-5
    const lateLaps = Math.max(0, lap - 1); // ramp only after the second lap

    this.density =
      lap === 0
        ? BOSS.lapOneDensity
        : Math.min(BOSS.maxDensity, 1 + lateLaps * BOSS.lapDensityStep);
    this.burstPacing =
      lap === 0
        ? BOSS.lapOneBurst
        : Math.max(BOSS.minBurstScale, 1 - lateLaps * BOSS.lapBurstStep);

    const pacingScale =
      lap === 0 ? BOSS.lapOnePacing : Math.max(BOSS.minPacingScale, 1 - lateLaps * BOSS.lapPacingStep);
    const speedScale =
      lap === 0
        ? BOSS.lapOneSpeed
        : Math.min(BOSS.maxSpeedScale, 1 + lateLaps * BOSS.lapSpeedStep);

    const baseInterval = Math.max(
      BOSS.fireIntervalMin,
      BOSS.fireIntervalBase - tier * BOSS.fireIntervalStep
    );
    // Late laps may dip a little under the normal floor, but never wildly.
    this.fireInterval = Math.max(BOSS.fireIntervalMin * pacingScale, baseInterval * pacingScale);
    this.bulletSpeed =
      Math.min(BOSS.bulletSpeedMax, BOSS.bulletSpeedBase + tier * BOSS.bulletSpeedStep) * speedScale;

    const tierShots = Math.min(BOSS.maxExtraShots, Math.floor(tier * BOSS.extraShotPerTier));
    this.extraShots =
      lap === 0
        ? Math.floor(tier * BOSS.lapOneExtraShotPerTier)
        : Math.min(BOSS.maxLateExtraShots, tierShots + lateLaps * BOSS.lapExtraShotStep);

    this.swaySpeed = BOSS.swaySpeed + Math.min(BOSS.swaySpeedMax, tier * 0.016);
    this.swayAmplitude = BOSS.swayAmplitude + Math.min(BOSS.swayAmplitudeMax, tier * 6);
  }

  /** Trims a bullet count for the current lap, never below `min`. */
  _count(count, min = 1) {
    return Math.max(min, Math.round(count * this.density));
  }

  get hittable() {
    return !this.dead;
  }

  get enraged() {
    return this.energy / this.energyMax <= BOSS.enrageThreshold;
  }

  get pacing() {
    return this.enraged ? this.fireInterval * BOSS.enragePacing : this.fireInterval;
  }

  takeDamage(amount) {
    if (!this.hittable) return false;
    this.energy = Math.max(0, this.energy - amount);
    this.flash = Math.min(1, this.flash + 0.45);
    if (this.energy <= 0) {
      this.dead = true;
      this.state = 'dead';
      this.pending.length = 0;
      return true;
    }
    return false;
  }

  update(dt) {
    this.time += dt;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 3.2);

    if (this.state === 'entering') {
      this.entranceT = clamp(this.entranceT + dt / BOSS.entranceDuration, 0, 1);
      this.y =
        BOSS.entranceStartY + (this.hoverY - BOSS.entranceStartY) * easeOutCubic(this.entranceT);
      this.x = VIEW.width / 2;
      if (this.entranceT >= 1) {
        // Align the sway phase so the first active frame starts exactly at
        // the entrance end position (field centre) instead of jumping to a
        // random offset. The boss then drifts away smoothly from there.
        this.swayAngle = -this.swayPhase;
        this.swayPhase2 = this.swayPhase * 0.47;
        this.state = 'active';
        this.fireTimer = 0.9;
      }
      this._emitEntryTrail();
      return;
    }

    if (this.state !== 'active') return;

    this._updateScheduled(dt);
    this._updateMovement(dt);

    this.fireTimer -= dt;
    if (this.fireTimer <= 0) this._attack();
  }

  _updateScheduled(dt) {
    for (let i = this.pending.length - 1; i >= 0; i -= 1) {
      const entry = this.pending[i];
      entry.t -= dt;
      if (entry.t <= 0) {
        this.pending.splice(i, 1);
        entry.run();
      }
    }
  }

  _updateMovement(dt) {
    // Enrage smoothly ramps the sway up (and back down if energy could ever
    // recover) instead of instantly rescaling a position derived from
    // absolute time — that rescale was teleporting bosses across the field.
    const targetBlend = this.enraged ? 1 : 0;
    const blendStep = dt / BOSS.swayBlendDuration;
    this.enrageBlend = clamp(this.enrageBlend + clamp(targetBlend - this.enrageBlend, -blendStep, blendStep), 0, 1);
    this.enragedActive = this.enrageBlend > 0.5;
    const amplitude = this.swayAmplitude * (1 + 0.18 * this.enrageBlend);
    const speed = this.swaySpeed * (1 + 0.25 * this.enrageBlend);
    this.swayAngle += dt * speed;
    const drift =
      Math.sin(this.swayAngle + this.swayPhase) * 0.78 +
      Math.sin(this.swayAngle * 0.47 + this.swayPhase2) * 0.22;
    const padding = this.visualRadius + BOSS.edgePadding;

    this.x = clamp(VIEW.width / 2 + drift * amplitude, padding, VIEW.width - padding);
    this.y = this.hoverY + Math.sin(this.time * 1.15) * 8 + 16 * this.enrageBlend;
  }

  _emitEntryTrail() {
    const particles = this.game.particles;
    for (const side of [-1, 1]) {
      particles.spawn({
        x: this.x + side * this.visualRadius * 0.72 + rand(-8, 8),
        y: this.y + rand(-8, 24),
        vx: rand(-18, 18),
        vy: rand(-160, -60),
        life: rand(0.25, 0.6),
        size: rand(2, 5),
        color: this.type.accent,
        streak: true,
      });
    }
  }

  /* ------------------------------- attacks ------------------------------- */

  _mounts() {
    const r = this.visualRadius;
    switch (this.type.id) {
      case 'saucer':
        return [
          { x: this.x - r * 0.86, y: this.y + r * 0.1 },
          { x: this.x + r * 0.86, y: this.y + r * 0.1 },
          { x: this.x, y: this.y + r * 0.14 },
        ];
      case 'cruiser':
        return [
          { x: this.x - r * 0.6, y: this.y + r * 0.25 },
          { x: this.x + r * 0.6, y: this.y + r * 0.25 },
          { x: this.x, y: this.y + r * 0.7 },
        ];
      case 'biomech':
        return [
          { x: this.x - r * 0.62, y: this.y + r * 0.2 },
          { x: this.x + r * 0.62, y: this.y + r * 0.2 },
          { x: this.x, y: this.y + r * 0.44 },
        ];
      case 'interceptor':
        return [
          { x: this.x - r * 0.58, y: this.y + r * 0.42 },
          { x: this.x + r * 0.58, y: this.y + r * 0.42 },
          { x: this.x, y: this.y + r * 0.3 },
        ];
      case 'dreadnought':
      default:
        return [
          { x: this.x - r * 0.55, y: this.y + r * 0.44 },
          { x: this.x + r * 0.55, y: this.y + r * 0.44 },
          { x: this.x, y: this.y + r * 0.56 },
        ];
    }
  }

  _aimAt(x, y, spread = 0) {
    const player = this.game.player;
    return Math.atan2(player.y - y, player.x - x) + rand(-spread, spread);
  }

  _fire(x, y, angle, options = {}) {
    const variant = options.variant ?? 'plasma';
    const style = VARIANTS[variant] ?? VARIANTS.plasma;
    const speedMultiplier = this.enraged ? BOSS.enrageSpeed : 1;
    const speed = (options.speed ?? this.bulletSpeed * style.speed) * speedMultiplier;
    this.game.spawnEnemyBullet(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, {
      kind: 'boss',
      variant,
      radius: options.radius ?? style.radius,
      color: options.color ?? this.type.bullet,
      accelX: options.accelX ?? 0,
      accelY: options.accelY ?? 0,
      trailInterval: options.trailInterval,
    });
  }

  /** Fan of shots aimed at the player. `base` overrides the aim direction. */
  _fan(x, y, count, spread, options = {}) {
    const base = options.base ?? this._aimAt(x, y, options.jitter ?? 0);
    count = this._count(count, 3);
    for (let i = 0; i < count; i += 1) {
      const offset = count === 1 ? 0 : (i / (count - 1) - 0.5) * spread;
      this._fire(x, y, base + offset, options);
    }
  }

  /** Parallel lances perpendicular to the travel direction. */
  _parallel(x, y, count, spacing, angle, options = {}) {
    const perpX = Math.cos(angle + Math.PI / 2);
    const perpY = Math.sin(angle + Math.PI / 2);
    count = this._count(count, 2);
    for (let i = 0; i < count; i += 1) {
      const offset = (i - (count - 1) / 2) * spacing;
      this._fire(x + perpX * offset, y + perpY * offset, angle, options);
    }
  }

  /** Evenly spaced arc of shots in fixed directions. */
  _arc(x, y, count, from, to, options = {}) {
    count = this._count(count, 3);
    for (let i = 0; i < count; i += 1) {
      const angle = count === 1 ? from : from + ((to - from) * i) / (count - 1);
      this._fire(x, y, angle, options);
    }
  }

  /** Field-wide descending wall with a clear gap lined up with the player. */
  _wall(count, { gap = 2, y = this.y + this.visualRadius * 0.45, variant = 'dart' } = {}) {
    const left = 46;
    const right = VIEW.width - 46;
    count = this._count(count, 7);
    if (!this._hasRoom(count)) return;
    const step = (right - left) / Math.max(1, count - 1);
    const player = this.game.player;
    const gapIndex = clamp(Math.round((player.x - left) / step), 1, count - 2);
    for (let i = 0; i < count; i += 1) {
      if (Math.abs(i - gapIndex) < gap / 2) continue;
      const x = left + step * i;
      this._fire(x, y, Math.PI / 2 + rand(-0.02, 0.02), { variant });
    }
  }

  _hasRoom(count) {
    let live = 0;
    for (const bullet of this.game.enemyBullets) {
      if (bullet.kind === 'boss') live += 1;
    }
    return live + count <= BOSS.maxBullets;
  }

  _telegraph(x, y, color = this.type.bullet, radius = 24) {
    this.game.particles.ring(x, y, { color, maxRadius: radius, duration: 0.3, width: 2 });
  }

  _schedule(delay, run) {
    this.pending.push({ t: delay, run });
  }

  _queueBurst(count, interval, run) {
    const shots = Math.max(2, Math.round(count * this.density));
    const step = interval * this.burstPacing;
    for (let i = 0; i < shots; i += 1) {
      this._schedule(i * step, () => run(i));
    }
  }

  _attack() {
    const patterns = ATTACKS[this.type.id] ?? DREADNOUGHT;
    const pattern = patterns[this.attackIndex % patterns.length];
    this.attackIndex += 1;

    pattern.run(this, this.extraShots);

    const heavyFactor = pattern.heavy ? 1.5 : 1;
    this.fireTimer = this.pacing * heavyFactor * rand(0.88, 1.12);
  }

  /* ------------------------------- rendering ----------------------------- */

  render(ctx) {
    if (this.dead) return;

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.scale(this.size, this.size);

    drawGlow(ctx, 0, 0, this.radius * 2, this.type.glow, 0.2);
    drawGlow(ctx, 0, 30, this.radius * 1.4, this.type.accent, 0.18);

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    switch (this.type.id) {
      case 'dreadnought':
        this._drawDreadnought(ctx);
        break;
      case 'saucer':
        this._drawSaucer(ctx);
        break;
      case 'cruiser':
        this._drawCruiser(ctx);
        break;
      case 'biomech':
        this._drawBiomech(ctx);
        break;
      default:
        this._drawInterceptor(ctx);
        break;
    }

    if (this.flash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = this.flash * 0.5;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, this.radius * 0.95, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    ctx.restore();

    this._renderEnergyBar(ctx);
  }

  _drawDreadnought(ctx) {
    const t = this.type;
    ctx.strokeStyle = withAlpha(t.accent, 0.8);
    ctx.lineWidth = 2;

    ctx.fillStyle = t.wing;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 24, -46);
      ctx.lineTo(side * 112, -32);
      ctx.lineTo(side * 120, 22);
      ctx.lineTo(side * 58, 54);
      ctx.lineTo(side * 20, 34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = withAlpha(t.body, 0.9);
      ctx.beginPath();
      ctx.moveTo(side * 30, -54);
      ctx.lineTo(side * 86, -62);
      ctx.lineTo(side * 96, -34);
      ctx.lineTo(side * 38, -24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = t.wing;
    }

    ctx.fillStyle = t.body;
    ctx.beginPath();
    ctx.moveTo(-44, -66);
    ctx.lineTo(44, -66);
    ctx.lineTo(66, -14);
    ctx.lineTo(52, 56);
    ctx.lineTo(0, 82);
    ctx.lineTo(-52, 56);
    ctx.lineTo(-66, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = withAlpha('#08152f', 0.72);
    ctx.beginPath();
    ctx.moveTo(-24, -38);
    ctx.lineTo(24, -38);
    ctx.lineTo(30, 30);
    ctx.lineTo(0, 50);
    ctx.lineTo(-30, 30);
    ctx.closePath();
    ctx.fill();

    // bridge + cannons
    drawGlow(ctx, 0, -26, 34, t.core, 0.7);
    ctx.fillStyle = t.core;
    ctx.beginPath();
    ctx.ellipse(0, -26, 18, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    for (const side of [-1, 1]) {
      const x = side * this.radius * 0.55;
      ctx.fillStyle = withAlpha(t.accent, 0.9);
      ctx.beginPath();
      ctx.roundRect(x - 14, 32, 28, 40, 7);
      ctx.fill();
      ctx.stroke();
      drawGlow(ctx, x, 62, 24, t.bullet, 0.5 + Math.sin(this.time * 8 + side) * 0.15);
      ctx.fillStyle = t.core;
      ctx.beginPath();
      ctx.arc(x, 66, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const side of [-1, 1]) {
      drawGlow(ctx, side * 88, 30, 20, '#7fd8ff', 0.55);
      ctx.fillStyle = '#9ff0ff';
      ctx.beginPath();
      ctx.ellipse(side * 88, 34, 7, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawSaucer(ctx) {
    const t = this.type;
    const ringPulse = 0.6 + Math.sin(this.time * 4) * 0.2;

    ctx.strokeStyle = withAlpha(t.accent, 0.85);
    ctx.lineWidth = 2;

    // rotating outer ring
    ctx.save();
    ctx.rotate(this.time * 0.6);
    ctx.strokeStyle = withAlpha(t.accent, 0.5);
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 18]);
    ctx.beginPath();
    ctx.ellipse(0, 8, this.radius * 1.04, this.radius * 0.46, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    ctx.fillStyle = t.wing;
    ctx.beginPath();
    ctx.ellipse(0, 10, this.radius, this.radius * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = t.body;
    ctx.beginPath();
    ctx.ellipse(0, -4, this.radius * 0.72, this.radius * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // dome
    ctx.fillStyle = withAlpha(t.core, 0.35);
    ctx.beginPath();
    ctx.arc(0, -6, this.radius * 0.4, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    drawGlow(ctx, 0, 0, 60, t.core, ringPulse);
    ctx.fillStyle = t.core;
    ctx.beginPath();
    ctx.ellipse(0, 4, 26, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    for (const side of [-1, 1]) {
      const x = side * this.radius * 0.92;
      drawGlow(ctx, x, 12, 30, t.bullet, ringPulse);
      ctx.fillStyle = withAlpha(t.accent, 0.95);
      ctx.beginPath();
      ctx.arc(x, 12, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = withAlpha(t.core, 0.9);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = t.core;
      ctx.beginPath();
      ctx.arc(x, 12, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const side of [-1, 1]) {
      ctx.fillStyle = withAlpha(t.accent, 0.45);
      ctx.beginPath();
      ctx.ellipse(side * 58, 18, 10, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawCruiser(ctx) {
    const t = this.type;
    ctx.strokeStyle = withAlpha(t.accent, 0.8);
    ctx.lineWidth = 2;

    // long central hull
    ctx.fillStyle = t.body;
    ctx.beginPath();
    ctx.moveTo(0, -104);
    ctx.lineTo(34, -54);
    ctx.lineTo(40, 46);
    ctx.lineTo(16, 88);
    ctx.lineTo(-16, 88);
    ctx.lineTo(-40, 46);
    ctx.lineTo(-34, -54);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = withAlpha('#052a2b', 0.65);
    ctx.beginPath();
    ctx.moveTo(0, -74);
    ctx.lineTo(14, -40);
    ctx.lineTo(10, 44);
    ctx.lineTo(0, 64);
    ctx.lineTo(-10, 44);
    ctx.lineTo(-14, -40);
    ctx.closePath();
    ctx.fill();

    // side turret wings
    for (const side of [-1, 1]) {
      ctx.fillStyle = t.wing;
      ctx.beginPath();
      ctx.moveTo(side * 34, -34);
      ctx.lineTo(side * 112, -6);
      ctx.lineTo(side * 104, 44);
      ctx.lineTo(side * 42, 30);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const x = side * this.radius * 0.66;
      ctx.fillStyle = withAlpha(t.accent, 0.9);
      ctx.beginPath();
      ctx.arc(x, 30, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = withAlpha(t.core, 0.8);
      ctx.stroke();
      drawGlow(ctx, x, 42, 22, t.bullet, 0.55 + Math.sin(this.time * 7 + side) * 0.15);
      ctx.fillStyle = t.core;
      ctx.beginPath();
      ctx.arc(x, 44, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // central cannon
    ctx.fillStyle = withAlpha(t.accent, 0.95);
    ctx.beginPath();
    ctx.roundRect(-16, 62, 32, 46, 8);
    ctx.fill();
    ctx.stroke();
    drawGlow(ctx, 0, 104, 34, t.bullet, 0.65);
    ctx.fillStyle = t.core;
    ctx.beginPath();
    ctx.ellipse(0, 106, 9, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    drawGlow(ctx, 0, -44, 44, t.core, 0.55);
    ctx.fillStyle = t.core;
    ctx.beginPath();
    ctx.ellipse(0, -44, 14, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawBiomech(ctx) {
    const t = this.type;
    const breathe = 1 + Math.sin(this.time * 2.4) * 0.03;
    ctx.save();
    ctx.scale(breathe, breathe);

    ctx.strokeStyle = withAlpha(t.accent, 0.75);
    ctx.lineWidth = 2.4;

    // membranous wings
    for (const side of [-1, 1]) {
      ctx.fillStyle = withAlpha(t.wing, 0.9);
      ctx.beginPath();
      ctx.moveTo(side * 20, -40);
      ctx.bezierCurveTo(side * 96, -80, side * 132, -6, side * 96, 54);
      ctx.bezierCurveTo(side * 66, 40, side * 46, 22, side * 22, 30);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = withAlpha(t.accent, 0.35);
      ctx.lineWidth = 1.2;
      for (let i = 1; i <= 3; i += 1) {
        ctx.beginPath();
        ctx.moveTo(side * 26, -20 + i * 12);
        ctx.quadraticCurveTo(side * (60 + i * 14), -34 + i * 20, side * (94 - i * 6), -20 + i * 22);
        ctx.stroke();
      }
      ctx.strokeStyle = withAlpha(t.accent, 0.75);
      ctx.lineWidth = 2.4;
    }

    // organic carapace
    ctx.fillStyle = t.body;
    ctx.beginPath();
    ctx.moveTo(0, -72);
    ctx.bezierCurveTo(34, -62, 48, -20, 42, 30);
    ctx.bezierCurveTo(34, 66, 16, 84, 0, 92);
    ctx.bezierCurveTo(-16, 84, -34, 66, -42, 30);
    ctx.bezierCurveTo(-48, -20, -34, -62, 0, -72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = withAlpha('#2a0a18', 0.55);
    ctx.beginPath();
    ctx.ellipse(0, 6, 20, 40, 0, 0, Math.PI * 2);
    ctx.fill();

    // glowing attack nodes
    const nodes = [
      { x: -this.radius * 0.72, y: 24, r: 13, phase: 0 },
      { x: 0, y: 52, r: 18, phase: 2 },
      { x: this.radius * 0.72, y: 24, r: 13, phase: 4 },
    ];
    for (const node of nodes) {
      const pulse = 0.6 + Math.sin(this.time * 5 + node.phase) * 0.25;
      drawGlow(ctx, node.x, node.y, node.r * 3, t.bullet, pulse);
      ctx.fillStyle = withAlpha(t.core, 0.95);
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = withAlpha(t.bullet, 0.9);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = t.wing;
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  _drawInterceptor(ctx) {
    const t = this.type;
    ctx.strokeStyle = withAlpha(t.accent, 0.85);
    ctx.lineWidth = 2;

    // swept attack wings
    for (const side of [-1, 1]) {
      ctx.fillStyle = t.wing;
      ctx.beginPath();
      ctx.moveTo(side * 16, -34);
      ctx.lineTo(side * 118, -2);
      ctx.lineTo(side * 78, 52);
      ctx.lineTo(side * 26, 20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = withAlpha(t.body, 0.95);
      ctx.beginPath();
      ctx.moveTo(side * 24, -30);
      ctx.lineTo(side * 82, -40);
      ctx.lineTo(side * 96, -12);
      ctx.lineTo(side * 30, -6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // blade hull
    ctx.fillStyle = t.body;
    ctx.beginPath();
    ctx.moveTo(0, -86);
    ctx.lineTo(30, -22);
    ctx.lineTo(24, 46);
    ctx.lineTo(0, 84);
    ctx.lineTo(-24, 46);
    ctx.lineTo(-30, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = withAlpha('#3a1c00', 0.6);
    ctx.beginPath();
    ctx.moveTo(0, -52);
    ctx.lineTo(12, -14);
    ctx.lineTo(0, 48);
    ctx.lineTo(-12, -14);
    ctx.closePath();
    ctx.fill();

    drawGlow(ctx, 0, -10, 40, t.core, 0.65);
    ctx.fillStyle = t.core;
    ctx.beginPath();
    ctx.ellipse(0, -10, 10, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // gun pods
    for (const side of [-1, 1]) {
      const x = side * this.radius * 0.6;
      const y = 36;
      ctx.fillStyle = withAlpha(t.accent, 0.95);
      ctx.beginPath();
      ctx.roundRect(x - 13, y - 18, 26, 46, 7);
      ctx.fill();
      ctx.stroke();
      drawGlow(ctx, x, y + 28, 26, t.bullet, 0.55 + Math.sin(this.time * 9 + side) * 0.2);
      ctx.fillStyle = t.core;
      ctx.beginPath();
      ctx.arc(x, y + 30, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const side of [-1, 1]) {
      drawGlow(ctx, side * 84, 46, 20, '#ffcf6b', 0.45);
    }
  }

  _renderEnergyBar(ctx) {
    const fraction = clamp(this.energy / this.energyMax, 0, 1);
    const width = clamp(this.visualRadius * 2.1, 290, 540);
    const height = 12;
    const x = this.x - width / 2;
    const y = Math.max(48, this.y - this.visualRadius - 36);
    const segments = 24;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '700 13px Consolas, monospace';
    ctx.fillStyle = withAlpha('#d8f2ff', 0.78);
    ctx.fillText(`${this.type.name}  ${Math.ceil(this.energy)}`, this.x, y - 10);

    ctx.fillStyle = 'rgba(2, 8, 22, 0.8)';
    ctx.strokeStyle = 'rgba(150, 210, 255, 0.4)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(x - 3, y - 3, width + 6, height + 6, 5);
    ctx.fill();
    ctx.stroke();

    const gradient = ctx.createLinearGradient(x, 0, x + width, 0);
    gradient.addColorStop(0, '#ff6b7a');
    gradient.addColorStop(0.55, '#ffd06a');
    gradient.addColorStop(1, '#66ffc8');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(2, width * fraction), height, 3);
    ctx.fill();

    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = 'rgba(2, 8, 22, 0.9)';
    ctx.lineWidth = 1;
    for (let i = 1; i < segments; i += 1) {
      const sx = x + (width / segments) * i;
      ctx.beginPath();
      ctx.moveTo(sx, y + 1);
      ctx.lineTo(sx, y + height - 1);
      ctx.stroke();
    }
    ctx.restore();
  }
}
