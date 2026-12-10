import {
  BOSS,
  CONTINUE,
  DIFFICULTY,
  EXTRA_LIVES,
  FIRE_MODES,
  LEVELS,
  MISSILE,
  ONE_UP,
  PLAYER,
  VIEW,
} from '../config/gameConfig.js';
import {
  clamp,
  distance,
  easeOutCubic,
  formatNumber,
  padNumber,
  rand,
  segmentIntersectsCircle,
  segmentIntersectsEllipse,
} from '../utils/math.js';
import { drawGlow, withAlpha } from '../utils/glow.js';
import { Input } from './Input.js';
import { Boss } from '../game/Boss.js';
import { Player } from '../game/Player.js';
import { Level } from '../game/Level.js';
import { ParticleSystem } from '../game/ParticleSystem.js';
import { Starfield } from '../game/Starfield.js';

/**
 * Game orchestration: loop, entities, collisions, scoring, transitions.
 * Rendering and update are strictly separate; all DOM work goes through the HUD.
 */
export class Game {
  constructor({ canvas, hud, audio, i18n, notify, onGameOver, onLevelComplete }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.stage = canvas.parentElement;
    this.hud = hud;
    this.audio = audio;
    this.i18n = i18n;
    this.notify = notify ?? (() => {});
    this.onGameOver = onGameOver ?? (() => {});
    this.onLevelComplete = onLevelComplete ?? (() => {});

    this.starfield = new Starfield(VIEW.width, VIEW.height);
    this.particles = new ParticleSystem();
    this.shipImage = new Image();
    this.shipImage.decoding = 'async';
    this.shipImage.src = `${import.meta.env.BASE_URL}icons/android-chrome-512x512.png`;

    this.player = new Player(this);
    this.input = new Input({ canvas, onMissile: () => this.tryLaunchMissile() });

    this.level = null;
    this.enemyBullets = [];
    this.bullet = null;
    this.pickups = [];
    this.missiles = [];
    this.floatingTexts = [];

    this.boss = null;
    this.bossSpawned = false;
    this.bossDefeated = false;
    this.victoryPending = false;
    this.victoryTimer = 0;
    this.victoryBurstTimer = 0;
    this.bossDropTimer = 0;
    this.awaitingNextLevel = false;

    this.score = 0;
    this.lives = PLAYER.startLives;
    this.levelNumber = 1;
    this.modeIndex = 0;
    this.streak = 0;
    this.cooldown = 0;
    this.nextLifeScore = EXTRA_LIVES.thresholds[0];
    this.extraLifeIndex = 0;
    this.oneUpsThisLevel = 0;
    this.continuesLeft = CONTINUE.creditsPerSession;
    this.gameOverShown = false;

    this.time = 0;
    this.shake = 0;
    this.flash = null;

    this.running = false;
    this.paused = false;
    this.loopId = 0;
    this.lastTime = 0;

    this.respawnTimer = 0;
    this.ending = false;
    this.endTimer = 0;
    this.finished = false;

    this.bannerEl = document.getElementById('level-banner');
    this.bannerEyebrow = document.getElementById('level-banner-eyebrow');
    this.bannerTitle = document.getElementById('level-banner-title');
    this.bannerSub = document.getElementById('level-banner-sub');
    this.bannerTimer = 0;

    this._loop = this._loop.bind(this);
    this._resize = this._resize.bind(this);
    window.addEventListener('resize', this._resize);

    this._resize();
  }

  _resize() {
    const rect = this.stage.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(rect.width * dpr);
    const pixelHeight = Math.round(rect.height * dpr);
    if (pixelWidth < 2 || pixelHeight < 2) return;
    this.canvas.style.width = `${Math.floor(rect.width)}px`;
    this.canvas.style.height = `${Math.floor(rect.height)}px`;
    if (this.canvas.width !== pixelWidth || this.canvas.height !== pixelHeight) {
      this.canvas.width = pixelWidth;
      this.canvas.height = pixelHeight;
    }
    this.ctx.setTransform(pixelWidth / VIEW.width, 0, 0, pixelHeight / VIEW.height, 0, 0);
    if (this.level) this.render();
  }

  /* ----------------------------- lifecycle ------------------------------ */

  resize() {
    this._resize();
  }

  start() {
    this._resize();
    this._resetRun();
    this.running = true;
    this.paused = false;
    this.finished = false;
    this.input.clear();
    this.audio.resumeMusic();
    this.audio.play('start');
    this.lastTime = 0;
    cancelAnimationFrame(this.loopId);
    this.loopId = requestAnimationFrame(this._loop);
    this._syncHud();
  }

  restart() {
    this.start();
  }

  pause() {
    if (!this.running || this.paused) return false;
    this.paused = true;
    this.input.clear();
    cancelAnimationFrame(this.loopId);
    this.loopId = 0;
    this.audio.pauseMusic();
    this.render();
    return true;
  }

  /**
   * Hold the simulation for a modal (e.g. the level-complete screen) without
   * touching the soundtrack: the loop stops, but the music source keeps
   * playing at the same volume and position, so the modal sits over silence
   * never — and continuing to the next level needs no audio restart.
   */
  suspendForModal() {
    if (!this.running || this.paused) return false;
    this.paused = true;
    this.input.clear();
    cancelAnimationFrame(this.loopId);
    this.loopId = 0;
    this.render();
    return true;
  }

  resume() {
    if (!this.running || !this.paused) return false;
    this.paused = false;
    this.lastTime = 0;
    this.audio.resumeMusic();
    cancelAnimationFrame(this.loopId);
    this.loopId = requestAnimationFrame(this._loop);
    return true;
  }

  stop() {
    this.running = false;
    this.paused = false;
    cancelAnimationFrame(this.loopId);
    this.loopId = 0;
    this.input.clear();
    this._hideBanner();
  }

  destroy() {
    this.stop();
    this.input.destroy();
    window.removeEventListener('resize', this._resize);
    window.clearTimeout(this.bannerTimer);
  }

  get isRunning() {
    return this.running;
  }

  get isPaused() {
    return this.paused;
  }

  _resetRun() {
    this.score = 0;
    this.lives = PLAYER.startLives;
    this.levelNumber = 1;
    this.modeIndex = 0;
    this.streak = 0;
    this.cooldown = 0;
    this.nextLifeScore = EXTRA_LIVES.thresholds[0];
    this.extraLifeIndex = 0;
    this.oneUpsThisLevel = 0;
    this.continuesLeft = CONTINUE.creditsPerSession;
    this.gameOverShown = false;
    this.time = 0;
    this.shake = 0;
    this.flash = null;
    this.enemyBullets.length = 0;
    this.bullet = null;
    this.pickups.length = 0;
    this.missiles.length = 0;
    this.particles.clear();
    this.floatingTexts.length = 0;
    this.respawnTimer = 0;
    this.ending = false;
    this.endTimer = 0;
    this.finished = false;
    this.awaitingNextLevel = false;
    this._clearBoss();
    this.player.resetFull();
    this.startLevel(1);
  }

  startLevel(number) {
    this.levelNumber = number;
    this.oneUpsThisLevel = 0;
    this.level = new Level(this, number);
    this.enemyBullets.length = 0;
    this.bullet = null;
    this.pickups.length = 0;
    this.missiles.length = 0;
    this.cooldown = 0;
    this.awaitingNextLevel = false;
    this._clearBoss();
    this._showLevelBanner('intro');
    this._syncHud();
  }

  _clearBoss() {
    this.boss = null;
    this.bossSpawned = false;
    this.bossDefeated = false;
    this.victoryPending = false;
    this.victoryTimer = 0;
    this.victoryBurstTimer = 0;
    this.bossDropTimer = 0;
  }

  /** Called by the app once the player confirms the next level. */
  continueToNextLevel() {
    if (!this.awaitingNextLevel) return;
    this.awaitingNextLevel = false;
    this.startLevel(this.levelNumber + 1);
    this.lastTime = 0;
    this.paused = false;
    cancelAnimationFrame(this.loopId);
    this.loopId = requestAnimationFrame(this._loop);
    this.audio.resumeMusic();
  }

  /* -------------------------------- loop -------------------------------- */

  _loop(timestamp) {
    if (!this.running || this.paused) return;
    const dt = this.lastTime > 0 ? Math.min(0.05, (timestamp - this.lastTime) / 1000) : 0;
    this.lastTime = timestamp;

    this.update(dt);
    this.render();
    this._syncHud();

    if (this.running && !this.paused) {
      this.loopId = requestAnimationFrame(this._loop);
    }
  }

  update(dt) {
    if (dt <= 0) {
      this.starfield.update(0.0001, this.player.vx);
      return;
    }

    this.time += dt;
    this.starfield.update(dt, this.player.vx);
    this.particles.update(dt);
    this._updateFloatingTexts(dt);
    this.shake = Math.max(0, this.shake - dt * 46);

    if (this.flash) {
      this.flash.alpha = Math.max(0, this.flash.alpha - this.flash.decay * dt);
      if (this.flash.alpha <= 0) this.flash = null;
    }

    if (this.ending) {
      this._updatePlayerRespawn(dt);
      this.updatePickups(dt);
      this.updateMissiles(dt);
      this._updateBullet(dt);
      this.endTimer -= dt;
      if (this.endTimer <= 0) this._finishRun();
      return;
    }

    this.player.update(dt, this.input);
    this._updatePlayerRespawn(dt);
    this.level.update(dt);
    this._updateBoss(dt);
    this._updateShooting(dt);
    this._updateEnemyBullets(dt);
    this._updateBullet(dt);
    this.updateMissiles(dt);
    this.updatePickups(dt);
    this._checkCollisions();
    this._updateLevelFlow(dt);
  }

  _updatePlayerRespawn(dt) {
    if (this.player.alive || this.ending) return;
    this.respawnTimer -= dt;
    if (this.respawnTimer <= 0) {
      this.player.respawn();
      this.cooldown = 0;
      this.particles.ring(this.player.x, this.player.y, {
        color: '#7fe8ff',
        maxRadius: 90,
        duration: 0.6,
        width: 2.5,
      });
    }
  }

  _updateLevelFlow(dt) {
    if (this.ending || !this.level) return;

    // All regular enemies are gone: the boss phase starts exactly once.
    if (
      this.level.state === 'active' &&
      this.level.aliveCount === 0 &&
      !this.bossSpawned &&
      !this.victoryPending
    ) {
      this._startBossPhase();
    }
  }

  _startBossPhase() {
    this.bossSpawned = true;
    this.level.state = 'boss';
    this.enemyBullets.length = 0;
    this.bullet = null;
    this.cooldown = 0;
    this.boss = new Boss(this, this.levelNumber);
    this.bossDropTimer = rand(BOSS.dropIntervalMin, BOSS.dropIntervalMax);
    this._showBossBanner(this.boss);
    this.audio.play('bossAlert');
  }

  _updateBoss(dt) {
    if (this.boss) {
      this.boss.update(dt);
      if (this.boss.state === 'active') this._updateBossDrops(dt);
    }

    if (!this.victoryPending) return;

    this.victoryTimer -= dt;
    this.victoryBurstTimer -= dt;
    if (this.victoryBurstTimer <= 0 && this.victoryTimer > 0) {
      this.victoryBurstTimer = 0.16;
      const x = rand(VIEW.width * 0.3, VIEW.width * 0.7);
      const y = rand(120, 420);
      this.particles.explosion(x, y, Math.random() < 0.5 ? '#ffd873' : '#7fe8ff', 320, 20);
      this.particles.ring(x, y, { color: '#ffd873', maxRadius: 90, duration: 0.6, width: 2 });
      this.shake = Math.max(this.shake, 10);
    }

    if (this.victoryTimer <= 0) {
      this.victoryPending = false;
      this.level.state = 'cleared';
      this._emitLevelComplete();
    }
  }

  _updateBossDrops(dt) {
    this.bossDropTimer -= dt;
    if (this.bossDropTimer > 0) return;
    this.bossDropTimer = rand(BOSS.dropIntervalMin, BOSS.dropIntervalMax);
    if (this.pickups.length >= BOSS.maxPickups) return;
    if (Math.random() > BOSS.dropChance) return;

    if (this._canGrantOneUp() && Math.random() < ONE_UP.bossDropsChance) {
      this._spawnPickup('life', rand(VIEW.width * 0.3, VIEW.width * 0.7), 120);
      return;
    }

    const canStock = this.player.missiles < MISSILE.maxStock;
    const kind = canStock && Math.random() < 0.5 ? 'missile' : 'score';
    this._spawnPickup(kind, rand(VIEW.width * 0.25, VIEW.width * 0.75), 120);
  }

  _onBossDefeated() {
    if (this.bossDefeated || !this.boss) return;
    const boss = this.boss;
    this.bossDefeated = true;
    this.boss = null;
    this.level.state = 'cleared';
    this.enemyBullets.length = 0;
    this.bullet = null;

    this.score += boss.reward;
    this._checkExtraLives();
    this._addFloatingText(boss.x, boss.y, `+${formatNumber(boss.reward, this.i18n.lang)}`, '#ffd873');

    this.shake = 42;
    this.flash = { color: '#ffffff', alpha: 0.7, decay: 1.6 };
    this.particles.explosion(boss.x, boss.y, '#ffd873', 520, 46);
    this.particles.explosion(boss.x + rand(-60, 60), boss.y + rand(-40, 40), '#ff8a3d', 380, 30);
    this.particles.explosion(boss.x, boss.y, '#ffffff', 260, 20);
    this.particles.ring(boss.x, boss.y, { color: '#fff0c2', maxRadius: 320, duration: 0.9, width: 7 });
    this.particles.ring(boss.x, boss.y, { color: '#7fe8ff', maxRadius: 420, duration: 1.2, width: 3 });

    if (this._canGrantOneUp() && Math.random() < ONE_UP.bossDropChanceOnDefeat) {
      this._spawnPickup('life', boss.x, boss.y + 90);
    }

    this.audio.play('bossExplode');
    this.audio.play('levelClear');

    this.victoryPending = true;
    this.victoryTimer = 2.0;
    this.victoryBurstTimer = 0.05;
    this._syncHud();
  }

  _emitLevelComplete() {
    if (this.awaitingNextLevel) return;
    this.awaitingNextLevel = true;
    this.onLevelComplete({
      level: this.levelNumber,
      score: this.score,
      missiles: this.player.missiles,
      maxMissiles: MISSILE.maxStock,
    });
  }

  /* ------------------------------ shooting ------------------------------ */

  get currentMode() {
    return FIRE_MODES[this.modeIndex];
  }

  _canShoot() {
    return (
      this.player.alive &&
      !this.ending &&
      this.level &&
      (this.level.state === 'active' || this.level.state === 'boss')
    );
  }

  _updateShooting(dt) {
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.bullet || !this.input.fire || this.cooldown > 0 || !this._canShoot()) return;
    this._spawnBullet();
  }

  _spawnBullet() {
    const mode = this.currentMode;
    this.bullet = {
      x: this.player.x,
      y: this.player.y - 42,
      speed: mode.speed,
      modeIndex: this.modeIndex,
      trailTimer: 0,
    };
    this.audio.play('shoot', { mode: mode.id });
    this.particles.muzzle(this.bullet.x, this.bullet.y, mode.color);
  }

  _updateBullet(dt) {
    if (!this.bullet) return;
    const bullet = this.bullet;
    const previousY = bullet.y;
    bullet.y -= bullet.speed * dt;
    bullet.trailTimer += dt;

    if (bullet.trailTimer > 0.018) {
      bullet.trailTimer = 0;
      const mode = FIRE_MODES[bullet.modeIndex];
      this.particles.spawn({
        x: bullet.x + rand(-1.6, 1.6),
        y: bullet.y + rand(0, 16),
        vx: rand(-14, 14),
        vy: rand(50, 130),
        life: rand(0.12, 0.28),
        size: rand(1.2, 2.6),
        color: mode.trail,
        streak: true,
      });
    }

    if (this.level) {
      for (const enemy of this.level.enemies) {
        if (!enemy.alive || enemy.y < -40) continue;
        if (segmentIntersectsCircle(bullet.x, previousY, bullet.x, bullet.y, enemy.x, enemy.y, enemy.radius + FIRE_MODES[0].width + 4)) {
          this.bullet = null;
          this._onBulletHit(enemy);
          return;
        }
      }
    }

    if (this.boss && this.boss.hittable) {
      const padding = FIRE_MODES[bullet.modeIndex].width + BOSS.bitRadiusPadding;
      if (
        segmentIntersectsEllipse(
          bullet.x,
          previousY,
          bullet.x,
          bullet.y,
          this.boss.x,
          this.boss.y,
          this.boss.hitRx + padding,
          this.boss.hitRy + padding
        )
      ) {
        const modeIndex = bullet.modeIndex;
        this.bullet = null;
        this._onBossBulletHit(modeIndex);
        return;
      }
    }

    if (bullet.y < -40) {
      this.bullet = null;
      this._onBulletMiss();
    }
  }

  _onBulletHit(enemy) {
    const wasMode = this.modeIndex;
    this.particles.burst(enemy.x, enemy.y, {
      color: FIRE_MODES[wasMode].color,
      count: 8,
      power: 180,
      life: 0.35,
      size: 2,
    });
    this.audio.play('enemyHit');
    this.destroyEnemy(enemy, 'cannon');
    this._advanceWeaponMode();
    this.cooldown = this.currentMode.delay * 0.6;
  }

  _onBossBulletHit(modeIndex) {
    const boss = this.boss;
    if (!boss) return;
    const damage = BOSS.weaponDamage[modeIndex] ?? 1;
    this.particles.burst(
      boss.x + rand(-boss.hitRx, boss.hitRx),
      boss.y + rand(-boss.hitRy * 0.5, boss.hitRy * 0.5),
      {
        color: FIRE_MODES[modeIndex].color,
        count: 10,
        power: 220,
        life: 0.4,
        size: 2.4,
      }
    );
    this.audio.play('enemyHit');
    this._advanceWeaponMode();
    this.cooldown = this.currentMode.delay * 0.6;
    if (boss.takeDamage(damage)) this._onBossDefeated();
  }

  /** Weapon progression is shared by regular enemies and bosses. */
  _advanceWeaponMode() {
    if (this.modeIndex === 0) {
      this.modeIndex = 1;
      this.streak = 0;
    } else {
      this.streak += 1;
      if (this.modeIndex === 1 && this.streak >= 5) {
        this.modeIndex = 2;
        this.streak = 0;
        this._showModeToast();
      }
    }
  }

  _onBulletMiss() {
    this.modeIndex = 0;
    this.streak = 0;
    this.cooldown = this.currentMode.delay * 0.6;
  }

  _showModeToast() {
    this.particles.ring(this.player.x, this.player.y - 10, {
      color: '#ffd873',
      maxRadius: 100,
      duration: 0.6,
      width: 2.4,
    });
  }

  /* ------------------------------ missiles ------------------------------ */

  tryLaunchMissile() {
    if (!this.running || this.paused || this.ending || !this.player.alive) return;
    if (!this.level || (this.level.state !== 'active' && this.level.state !== 'boss')) return;
    if (this.player.missiles <= 0) return;
    this.player.missiles -= 1;
    this.missiles.push({
      x: this.player.x,
      y: this.player.y - 44,
      trailTimer: 0,
    });
    this.audio.play('missileLaunch');
    this.particles.ring(this.player.x, this.player.y - 30, {
      color: '#ffb75e',
      maxRadius: 46,
      duration: 0.35,
      width: 2,
    });
    this._syncHud();
  }

  updateMissiles(dt) {
    for (let i = this.missiles.length - 1; i >= 0; i -= 1) {
      const missile = this.missiles[i];
      missile.y -= MISSILE.speed * dt;
      missile.trailTimer += dt;

      if (missile.trailTimer > 0.012) {
        missile.trailTimer = 0;
        this.particles.spawn({
          x: missile.x + rand(-2, 2),
          y: missile.y + rand(4, 16),
          vx: rand(-22, 22),
          vy: rand(60, 150),
          life: rand(0.18, 0.42),
          size: rand(1.6, 3.6),
          color: Math.random() < 0.45 ? '#ffd873' : '#ff8a3d',
          streak: true,
        });
      }

      if (this.boss && !this.boss.dead && distance(missile.x, missile.y, this.boss.x, this.boss.y) < this.boss.hitRadius + 18) {
        this.missiles.splice(i, 1);
        this.detonateMissile(this.boss.x, this.boss.y - 40);
        continue;
      }

      if (this.level) {
        let hit = false;
        for (const enemy of this.level.enemies) {
          if (!enemy.alive || enemy.y < -40) continue;
          if (distance(missile.x, missile.y, enemy.x, enemy.y) < enemy.radius + 16) {
            this.missiles.splice(i, 1);
            this.detonateMissile(enemy.x, enemy.y);
            hit = true;
            break;
          }
        }
        if (hit) continue;
      }

      if (missile.y <= MISSILE.detonateY) {
        this.missiles.splice(i, 1);
        this.detonateMissile(missile.x, missile.y);
      }
    }
  }

  detonateMissile(x, y) {
    this.audio.play('missileExplode');
    this.shake = Math.max(this.shake, 28);
    this.flash = { color: '#ffdca0', alpha: 0.42, decay: 2.1 };

    this.particles.explosion(x, y, '#ffd873', 420, 34);
    this.particles.explosion(x + rand(-30, 30), y + rand(-30, 30), '#ff8a3d', 280, 18);
    this.particles.ring(x, y, { color: '#fff0c2', maxRadius: MISSILE.radius * 1.15, duration: 0.7, width: 6 });
    this.particles.ring(x, y, { color: '#ffb45e', maxRadius: MISSILE.radius * 1.5, duration: 0.9, width: 3 });

    if (this.boss && !this.boss.dead) {
      if (distance(x, y, this.boss.x, this.boss.y) <= MISSILE.radius + this.boss.hitRadius) {
        if (this.boss.takeDamage(BOSS.missileDamage)) this._onBossDefeated();
      }
    }

    if (!this.level) return;
    const victims = [];
    for (const enemy of this.level.enemies) {
      if (!enemy.alive) continue;
      const blastRadius = MISSILE.radius + enemy.radius * MISSILE.radiusDamagePadding;
      if (distance(x, y, enemy.x, enemy.y) <= blastRadius) victims.push(enemy);
    }
    for (const enemy of victims) {
      this.destroyEnemy(enemy, 'missile');
    }
    if (victims.length > 0) {
      this.shake = Math.max(this.shake, 36);
    }
  }

  /* ------------------------------- enemies ------------------------------ */

  spawnEnemyBullet(
    x,
    y,
    vx,
    vy,
    {
      kind = 'enemy',
      radius,
      color,
      variant,
      accelX = 0,
      accelY = 0,
      trailInterval,
    } = {}
  ) {
    if (kind === 'boss') {
      let bossBullets = 0;
      for (const bullet of this.enemyBullets) if (bullet.kind === 'boss') bossBullets += 1;
      if (bossBullets >= BOSS.maxBullets) return;
    } else if (this.enemyBullets.length >= DIFFICULTY.maxEnemyBullets) {
      return;
    }

    this.enemyBullets.push({
      x,
      y,
      vx,
      vy,
      kind,
      radius: radius ?? DIFFICULTY.enemyBulletRadius,
      color: color ?? '#ff6b7a',
      variant,
      accelX,
      accelY,
      trailInterval,
      trailTimer: 0,
      age: 0,
    });
  }

  _updateEnemyBullets(dt) {
    for (let i = this.enemyBullets.length - 1; i >= 0; i -= 1) {
      const bullet = this.enemyBullets[i];
      bullet.age += dt;
      if (bullet.accelX) bullet.vx += bullet.accelX * dt;
      if (bullet.accelY) bullet.vy += bullet.accelY * dt;
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      bullet.trailTimer += dt;
      // Rail lances are drawn as solid streaks, everything else emits a short trail.
      const trailInterval =
        bullet.trailInterval ?? (bullet.kind === 'boss' ? 0.08 : 0.05);
      if (bullet.variant !== 'rail' && bullet.trailTimer > trailInterval) {
        bullet.trailTimer = 0;
        this.particles.spawn({
          x: bullet.x,
          y: bullet.y,
          vx: rand(-12, 12),
          vy: rand(-12, 12),
          life: 0.18,
          size: 1.4,
          color: bullet.color ?? '#ff7a72',
        });
      }
      if (
        bullet.y > VIEW.height + 60 ||
        bullet.y < -60 ||
        bullet.x < -60 ||
        bullet.x > VIEW.width + 60
      ) {
        this.enemyBullets.splice(i, 1);
      }
    }
  }

  _checkCollisions() {
    if (this.player.alive && this.player.invulnerable <= 0) {
      const hitRadius = PLAYER.radius;

      for (const bullet of this.enemyBullets) {
        if (distance(bullet.x, bullet.y, this.player.x, this.player.y) < hitRadius + bullet.radius) {
          this._playerHit();
          return;
        }
      }

      if (this.level) {
        for (const enemy of this.level.enemies) {
          if (!enemy.alive || enemy.y < -30) continue;
          if (distance(enemy.x, enemy.y, this.player.x, this.player.y) < hitRadius + enemy.radius * 0.72) {
            this.destroyEnemy(enemy, 'collision');
            this._playerHit();
            return;
          }
        }
      }
    }

    if (this.player.alive) {
      for (let i = this.pickups.length - 1; i >= 0; i -= 1) {
        const pickup = this.pickups[i];
        if (distance(pickup.x, pickup.y, this.player.x, this.player.y) < MISSILE.pickupRadius + 16) {
          if (this._collectPickup(pickup)) this.pickups.splice(i, 1);
        }
      }
    }
  }

  _playerHit() {
    if (!this.player.alive || this.player.invulnerable > 0 || this.ending) return;
    this.player.beginDeath();
    this.lives = Math.max(0, this.lives - 1);
    this.bullet = null;
    this.cooldown = 0;
    this.enemyBullets.length = 0;
    this.respawnTimer = PLAYER.respawnDelay;
    this.shake = 24;
    this.flash = { color: '#ff6b7a', alpha: 0.32, decay: 1.8 };

    this.particles.explosion(this.player.x, this.player.y, '#7fe8ff', 430, 36);
    this.particles.explosion(this.player.x, this.player.y, '#ffd08a', 280, 16);
    this.particles.ring(this.player.x, this.player.y, { color: '#9af6ff', maxRadius: 150, duration: 0.8, width: 4 });
    this.audio.play('playerExplode');

    if (this.lives <= 0) {
      this.ending = true;
      this.endTimer = 1.5;
      this.level.state = 'clearing';
      this._hideBanner();
    }
    this._syncHud();
  }

  destroyEnemy(enemy, source = 'cannon') {
    if (!enemy || !enemy.alive || !this.level) return;
    const points = this._pointsFor(enemy);
    this.level.markDestroyed(enemy);

    this.particles.explosion(enemy.x, enemy.y, enemy.type.body, source === 'missile' ? 340 : 270, 18);
    if (source === 'collision') {
      this.particles.explosion(enemy.x, enemy.y, '#ffffff', 200, 10);
    }
    this.particles.ring(enemy.x, enemy.y, {
      color: enemy.type.accent,
      maxRadius: 65,
      duration: 0.45,
      width: 2,
    });
    this.audio.play('enemyExplode');
    this.shake = Math.max(this.shake, source === 'missile' ? 7 : 4);

    this.score += points;
    this._addFloatingText(enemy.x, enemy.y, `+${formatNumber(points, this.i18n.lang)}`, enemy.type.body);
    this._checkExtraLives();

    if (
      enemy.hasMissile &&
      this.player.missiles < MISSILE.maxStock &&
      this.pickups.length < BOSS.maxPickups &&
      !this.ending
    ) {
      this._spawnPickup('missile', enemy.x, enemy.y + 8);
    } else if (
      !this.ending &&
      this._canGrantOneUp() &&
      this.pickups.length < BOSS.maxPickups &&
      Math.random() < ONE_UP.enemyDropChance
    ) {
      this._spawnPickup('life', enemy.x, enemy.y + 8);
    }
    this._syncHud();
  }

  _pointsFor(enemy) {
    const multiplier =
      1 + Math.min(this.levelNumber - 1, LEVELS.scoreMultiplierCap) * LEVELS.scoreMultiplierStep;
    return Math.round(enemy.type.points * multiplier);
  }

  _checkExtraLives() {
    while (this.score >= this.nextLifeScore) {
      if (this.lives < PLAYER.maxLives) {
        this.lives += 1;
        this.particles.ring(this.player.x, this.player.y, {
          color: '#ffcf6b',
          maxRadius: 120,
          duration: 0.9,
          width: 3,
        });
        this.particles.burst(this.player.x, this.player.y, {
          color: '#ffcf6b',
          count: 24,
          power: 220,
          life: 0.8,
          size: 2.6,
        });
        this.audio.play('extraLife');
        this.notify('extra-life');
      }

      this.extraLifeIndex += 1;
      if (this.extraLifeIndex < EXTRA_LIVES.thresholds.length) {
        this.nextLifeScore = EXTRA_LIVES.thresholds[this.extraLifeIndex];
      } else {
        this.nextLifeScore += EXTRA_LIVES.stepAfterLast;
      }
      this._syncHud();
    }
  }

  /* -------------------------------- pickup ------------------------------ */

  _spawnPickup(kind, x, y) {
    this.pickups.push({
      kind,
      x,
      y,
      baseX: x,
      phase: rand(0, Math.PI * 2),
      vy: MISSILE.pickupFallSpeed,
      value: kind === 'score' ? BOSS.scoreDropValue : 0,
    });
  }

  updatePickups(dt) {
    for (let i = this.pickups.length - 1; i >= 0; i -= 1) {
      const pickup = this.pickups[i];
      pickup.phase += dt * 3;
      pickup.y += pickup.vy * dt;
      pickup.x = pickup.baseX + Math.sin(pickup.phase) * 12;
      if (pickup.y > VIEW.height + 40) this.pickups.splice(i, 1);
    }
  }

  _canGrantOneUp() {
    return (
      this.oneUpsThisLevel < ONE_UP.maxPerLevel &&
      !this.pickups.some((pickup) => pickup.kind === 'life')
    );
  }

  _collectPickup(pickup) {
    if (pickup.kind === 'life') {
      // The pickup itself is still on the field here, so the per-level grant
      // check must ignore it — only the count and the lives cap apply.
      if (this.lives >= PLAYER.maxLives || this.oneUpsThisLevel >= ONE_UP.maxPerLevel) return false;
      this.oneUpsThisLevel += 1;
      this.lives += 1;
      this.particles.ring(this.player.x, this.player.y, {
        color: '#ffcf6b',
        maxRadius: 140,
        duration: 0.9,
        width: 3,
      });
      this.particles.burst(this.player.x, this.player.y, {
        color: '#ffcf6b',
        count: 26,
        power: 240,
        life: 0.85,
        size: 2.8,
      });
      this.audio.play('extraLife');
      this.notify('one-up');
      this._syncHud();
      return true;
    }

    if (pickup.kind === 'missile') {
      if (this.player.missiles >= MISSILE.maxStock) return false;
      this.player.missiles += 1;
      this.particles.burst(pickup.x, pickup.y, {
        color: '#ffd873',
        count: 20,
        power: 210,
        life: 0.6,
        size: 2.4,
      });
      this.audio.play('pickup');
      this.notify('missile-ready');
    } else {
      this.score += pickup.value;
      this._checkExtraLives();
      this._addFloatingText(pickup.x, pickup.y, `+${formatNumber(pickup.value, this.i18n.lang)}`, '#ffd873');
      this.particles.burst(pickup.x, pickup.y, {
        color: '#ffcf6b',
        count: 18,
        power: 200,
        life: 0.55,
        size: 2.2,
      });
      this.audio.play('pickup');
    }

    this.particles.ring(this.player.x, this.player.y, {
      color: '#ffcf6b',
      maxRadius: 80,
      duration: 0.5,
      width: 2,
    });
    this._syncHud();
    return true;
  }

  /* ------------------------------ transitions --------------------------- */

  /**
   * The run has ended (lives exhausted). If a continue credit remains, the
   * game-over screen offers one; the credit is spent only when the player
   * confirms. With no credits left this is the final game over.
   */
  _finishRun() {
    if (this.finished || this.gameOverShown) return;
    this.gameOverShown = true;
    this.running = false;
    cancelAnimationFrame(this.loopId);
    this.loopId = 0;
    if (this.continuesLeft <= 0) this.finished = true;
    this.audio.play('gameOver');
    this.onGameOver({
      score: this.score,
      level: this.levelNumber,
      continuesLeft: this.continuesLeft,
    });
  }

  get canContinue() {
    return this.gameOverShown && !this.finished && this.continuesLeft > 0;
  }

  /**
   * Spend one continue credit and resume exactly where the run ended: same
   * level and score, same weapon and missiles, and — mid-boss — the same
   * boss with its remaining energy and phase. Enemy bullets are cleared so
   * the restored ship gets a fair re-entry under a short shield.
   */
  continueFromGameOver() {
    if (!this.canContinue) return false;
    this.continuesLeft -= 1;
    this.gameOverShown = false;
    this.finished = false;
    this.ending = false;
    this.endTimer = 0;
    this.lives = Math.min(PLAYER.maxLives, CONTINUE.livesOnContinue);
    this.enemyBullets.length = 0;
    this.bullet = null;
    this.cooldown = 0;
    this.respawnTimer = 0;
    if (this.boss) this.boss.pending.length = 0;
    // The death flipped the level into its end-of-run state; restore the
    // phase matching the fight so shooting/collisions resume normally.
    if (this.level) this.level.state = this.boss ? 'boss' : 'active';
    this.player.respawn();
    this.player.invulnerable = CONTINUE.invulnerability;
    this.running = true;
    this.paused = false;
    this.lastTime = 0;
    this.input.clear();
    this.audio.resumeMusic();
    this.audio.play('start');
    cancelAnimationFrame(this.loopId);
    this.loopId = requestAnimationFrame(this._loop);
    this._syncHud();
    return true;
  }

  /** Spend all remaining credits: the game-over screen becomes final. */
  exhaustContinues() {
    if (!this.gameOverShown || this.finished) return;
    this.continuesLeft = 0;
    this.finished = true;
    this.onGameOver({
      score: this.score,
      level: this.levelNumber,
      continuesLeft: 0,
      final: true,
    });
  }

  _updateFloatingTexts(dt) {
    for (let i = this.floatingTexts.length - 1; i >= 0; i -= 1) {
      const text = this.floatingTexts[i];
      text.life -= dt;
      text.y -= 42 * dt;
      if (text.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  _addFloatingText(x, y, value, color) {
    if (this.floatingTexts.length >= 14) this.floatingTexts.shift();
    this.floatingTexts.push({ x, y, value, color, life: 0.85, maxLife: 0.85 });
  }

  /* -------------------------------- banner ------------------------------ */

  _showLevelBanner(kind) {
    if (!this.bannerEl) return;
    window.clearTimeout(this.bannerTimer);

    const sector = padNumber(this.levelNumber, 2);
    this.bannerEyebrow.textContent =
      kind === 'intro' ? this.i18n.t('level.sector', { n: sector }) : this.i18n.t('level.cleared');
    this.bannerTitle.textContent = this.i18n.t('level.title', { level: this.levelNumber });
    this.bannerSub.textContent = kind === 'intro' ? this.i18n.t('level.ready') : this.i18n.t('level.next');

    this.bannerEl.classList.remove('is-visible', 'level-banner--boss');
    void this.bannerEl.offsetWidth;
    this.bannerEl.classList.add('is-visible');

    this.bannerTimer = window.setTimeout(() => {
      this.bannerEl.classList.remove('is-visible');
    }, kind === 'intro' ? LEVELS.introDuration * 1000 : LEVELS.clearBannerDuration * 1000 - 200);
  }

  _showBossBanner(boss) {
    if (!this.bannerEl) return;
    window.clearTimeout(this.bannerTimer);
    this.bannerEyebrow.textContent = this.i18n.t('boss.warning');
    this.bannerTitle.textContent = boss.type.name;
    this.bannerSub.textContent = this.i18n.t('boss.incoming');
    this.bannerEl.classList.remove('is-visible');
    void this.bannerEl.offsetWidth;
    this.bannerEl.classList.add('is-visible', 'level-banner--boss');
    this.bannerTimer = window.setTimeout(() => {
      this.bannerEl.classList.remove('is-visible', 'level-banner--boss');
    }, 2200);
  }

  _hideBanner() {
    window.clearTimeout(this.bannerTimer);
    this.bannerEl?.classList.remove('is-visible', 'level-banner--boss');
  }

  /* --------------------------------- HUD -------------------------------- */

  _syncHud() {
    this.hud.update({
      score: this.score,
      lives: this.lives,
      level: this.levelNumber,
      mode: this.currentMode.id,
      modeKey: this.currentMode.nameKey,
      missiles: this.player.missiles,
      maxMissiles: MISSILE.maxStock,
      boss: this.boss ? this.boss.energy / this.boss.energyMax : null,
    });
  }

  /* -------------------------------- render ------------------------------ */

  render() {
    const ctx = this.ctx;
    if (!ctx) return;

    const shakeX = this.shake > 0 ? rand(-this.shake, this.shake) * 0.5 : 0;
    const shakeY = this.shake > 0 ? rand(-this.shake, this.shake) * 0.5 : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    this.starfield.render(ctx);

    for (const pickup of this.pickups) this._renderPickup(ctx, pickup);

    if (this.level) {
      for (const enemy of this.level.enemies) enemy.render(ctx);
    }

    if (this.boss) this.boss.render(ctx);

    this._renderEnemyBullets(ctx);
    this._renderBullet(ctx);
    this._renderMissiles(ctx);

    this.player.render(ctx);
    this._renderStowedMissiles(ctx);

    this.particles.render(ctx);
    this._renderFloatingTexts(ctx);

    if (this.flash) {
      ctx.globalAlpha = this.flash.alpha;
      ctx.fillStyle = this.flash.color;
      ctx.fillRect(-40, -40, VIEW.width + 80, VIEW.height + 80);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  _renderBullet(ctx) {
    if (!this.bullet) return;
    const mode = FIRE_MODES[this.bullet.modeIndex];
    const { x, y } = this.bullet;

    drawGlow(ctx, x, y, mode.glow * 1.5, mode.color, 0.75);
    drawGlow(ctx, x, y, mode.glow * 2.4, mode.trail, 0.3);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const gradient = ctx.createLinearGradient(x, y - mode.length, x, y + 10);
    gradient.addColorStop(0, withAlpha(mode.color, 0));
    gradient.addColorStop(0.45, withAlpha(mode.color, 0.75));
    gradient.addColorStop(1, '#ffffff');
    ctx.strokeStyle = gradient;
    ctx.lineWidth = mode.width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y - mode.length);
    ctx.lineTo(x, y + 8);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, mode.width * 0.75, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _renderEnemyBullets(ctx) {
    for (const bullet of this.enemyBullets) {
      if (bullet.kind === 'boss') {
        this._renderBossBullet(ctx, bullet);
        continue;
      }
      const color = bullet.color ?? '#ff6b7a';
      drawGlow(ctx, bullet.x, bullet.y, 26, color, 0.65);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const gradient = ctx.createLinearGradient(
        bullet.x,
        bullet.y,
        bullet.x - bullet.vx * 0.045,
        bullet.y - bullet.vy * 0.045
      );
      gradient.addColorStop(0, '#fff2e8');
      gradient.addColorStop(0.5, color);
      gradient.addColorStop(1, withAlpha(color, 0));
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bullet.x, bullet.y);
      ctx.lineTo(bullet.x - bullet.vx * 0.045, bullet.y - bullet.vy * 0.045);
      ctx.stroke();
      ctx.fillStyle = '#fff0e6';
      ctx.beginPath();
      ctx.arc(bullet.x, bullet.y, Math.max(2.2, bullet.radius * 0.52), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /** Boss projectiles: every variant gets its own silhouette and trail length. */
  _renderBossBullet(ctx, bullet) {
    const color = bullet.color ?? '#ff9a5c';
    const variant = bullet.variant ?? 'plasma';
    const speed = Math.hypot(bullet.vx, bullet.vy) || 1;
    const nx = bullet.vx / speed;
    const ny = bullet.vy / speed;
    const { x, y, radius } = bullet;

    if (variant === 'rail') {
      const length = 48;
      drawGlow(ctx, x, y, 24, color, 0.62);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.strokeStyle = withAlpha(color, 0.62);
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - nx * length, y - ny * length);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - nx * length * 0.92, y - ny * length * 0.92);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (variant === 'dart') {
      drawGlow(ctx, x, y, 22, color, 0.78);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      const gradient = ctx.createLinearGradient(x, y, x - nx * 38, y - ny * 38);
      gradient.addColorStop(0, '#ffffff');
      gradient.addColorStop(0.45, withAlpha(color, 0.9));
      gradient.addColorStop(1, withAlpha(color, 0));
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - nx * 38, y - ny * 38);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (variant === 'orb') {
      const pulse = 1 + Math.sin(bullet.age * 11 + radius) * 0.09;
      const r = radius * pulse;
      drawGlow(ctx, x, y, r * 3.6, color, 0.8);
      drawGlow(ctx, x, y, r * 1.9, '#ffffff', 0.4);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const gradient = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
      gradient.addColorStop(0, '#ffffff');
      gradient.addColorStop(0.55, color);
      gradient.addColorStop(1, withAlpha(color, 0.15));
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = withAlpha('#ffffff', 0.6);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(x, y, r * 1.08, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (variant === 'fan') {
      drawGlow(ctx, x, y, 30, color, 0.7);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = '#fff6ee';
      ctx.beginPath();
      ctx.arc(x, y, radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = withAlpha(color, 0.98);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, radius * 0.95, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // plasma — the standard boss energy bolt.
    drawGlow(ctx, x, y, 30, color, 0.78);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const gradient = ctx.createLinearGradient(x, y, x - bullet.vx * 0.05, y - bullet.vy * 0.05);
    gradient.addColorStop(0, '#fff2e8');
    gradient.addColorStop(0.5, color);
    gradient.addColorStop(1, withAlpha(color, 0));
    ctx.strokeStyle = gradient;
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - bullet.vx * 0.05, y - bullet.vy * 0.05);
    ctx.stroke();
    ctx.fillStyle = '#fff0e6';
    ctx.beginPath();
    ctx.arc(x, y, Math.max(3, radius * 0.62), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _renderMissiles(ctx) {
    for (const missile of this.missiles) {
      const { x, y } = missile;
      ctx.save();
      ctx.translate(x, y);
      drawGlow(ctx, 0, 0, 46, '#ffcf6b', 0.7);
      drawGlow(ctx, 0, 16, 26, '#ff7a3d', 0.55);

      ctx.fillStyle = '#f3f6ff';
      ctx.strokeStyle = '#ffcf6b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -22);
      ctx.lineTo(7, -6);
      ctx.lineTo(6, 10);
      ctx.lineTo(0, 18);
      ctx.lineTo(-6, 10);
      ctx.lineTo(-7, -6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffcf6b';
      ctx.beginPath();
      ctx.moveTo(-7, 2);
      ctx.lineTo(-14, 12);
      ctx.lineTo(-6, 9);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(7, 2);
      ctx.lineTo(14, 12);
      ctx.lineTo(6, 9);
      ctx.closePath();
      ctx.fill();

      ctx.globalCompositeOperation = 'lighter';
      const flame = 0.7 + Math.sin(this.time * 30) * 0.25;
      ctx.fillStyle = withAlpha('#ffd873', flame);
      ctx.beginPath();
      ctx.ellipse(0, 22, 4.5, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _renderStowedMissiles(ctx) {
    const count = this.player.missiles;
    if (count <= 0 || !this.player.alive) return;

    // One rocket rides on the right flank; a second one mirrors it on the left.
    const sides = count >= 2 ? [1, -1] : [1];
    const angle = this.player.tilt;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    for (const side of sides) {
      const offsetX = MISSILE.stowOffsetX * side;
      const offsetY = MISSILE.stowOffsetY;
      const x = this.player.x + offsetX * cos - offsetY * sin;
      const y = this.player.y + offsetX * sin + offsetY * cos;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      drawGlow(ctx, 0, 0, 22, '#ffcf6b', 0.35);
      ctx.fillStyle = '#eef5ff';
      ctx.strokeStyle = '#ffcf6b';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(4.5, -2);
      ctx.lineTo(3.5, 7);
      ctx.lineTo(0, 11);
      ctx.lineTo(-3.5, 7);
      ctx.lineTo(-4.5, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  /**
   * Shared prize badge: dark disc, mint ring, outer halo and an orbiting
   * spark. Drawn before the pickup's own rotation so the ring stays put
   * while the icon inside may wobble/spin. Every prize gets it, so a bonus
   * reads as a bonus at a glance and never as a projectile.
   */
  _drawPrizeBadge(ctx, pickup) {
    const badgePulse = 0.5 + Math.sin(this.time * 6 + pickup.phase) * 0.5; // 0..1
    const badgeRadius = 30 + badgePulse * 1.8;

    drawGlow(ctx, 0, 0, 52, '#00e5a0', 0.45 + badgePulse * 0.2);

    // Dark disc guarantees contrast against the starfield and effects.
    const disc = ctx.createRadialGradient(0, 0, 4, 0, 0, badgeRadius);
    disc.addColorStop(0, 'rgba(6, 34, 28, 0.82)');
    disc.addColorStop(0.75, 'rgba(4, 24, 24, 0.86)');
    disc.addColorStop(1, 'rgba(3, 18, 20, 0.88)');
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(0, 0, badgeRadius, 0, Math.PI * 2);
    ctx.fill();

    // Solid mint ring + soft outer halo ring.
    ctx.strokeStyle = withAlpha('#2bffb0', 0.85 + badgePulse * 0.1);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, badgeRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = withAlpha('#7dffe0', 0.28 + badgePulse * 0.22);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, badgeRadius + 5 + badgePulse * 2, 0, Math.PI * 2);
    ctx.stroke();

    // Orbiting sparkle on the ring — motion cue that this is a prize.
    const sparkAngle = this.time * 2.4 + pickup.phase;
    const sparkX = Math.cos(sparkAngle) * badgeRadius;
    const sparkY = Math.sin(sparkAngle) * badgeRadius;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = withAlpha('#a9ffe3', 0.9);
    ctx.beginPath();
    ctx.arc(sparkX, sparkY, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _renderPickup(ctx, pickup) {
    ctx.save();
    ctx.translate(pickup.x, pickup.y);
    const pulse = 0.6 + Math.sin(this.time * 6 + pickup.phase) * 0.2;

    if (pickup.kind === 'life') {
      drawGlow(ctx, 0, 0, 56, '#ffcf6b', pulse);
      drawGlow(ctx, 0, 0, 30, '#fff3c4', pulse * 0.8);

      // Shared prize badge behind the capsule (see _drawPrizeBadge).
      this._drawPrizeBadge(ctx, pickup);

      // Golden capsule with a ship silhouette inside the badge.
      ctx.rotate(Math.sin(pickup.phase) * 0.12);

      const gradient = ctx.createRadialGradient(-6, -8, 2, 0, 0, 22);
      gradient.addColorStop(0, '#fffaf0');
      gradient.addColorStop(0.55, '#ffd873');
      gradient.addColorStop(1, '#ff8a3d');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff0c2';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Tiny reserve ship inside the capsule.
      ctx.fillStyle = '#0e1c36';
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(5, 3);
      ctx.lineTo(8, 9);
      ctx.lineTo(3, 7);
      ctx.lineTo(0, 10);
      ctx.lineTo(-3, 7);
      ctx.lineTo(-8, 9);
      ctx.lineTo(-5, 3);
      ctx.closePath();
      ctx.fill();

      ctx.save();
      ctx.rotate(-Math.sin(pickup.phase) * 0.12);
      ctx.font = '700 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#ff8a3d';
      ctx.shadowBlur = 8;
      ctx.fillText('ONE UP', 0, 46);
      ctx.restore();
    } else if (pickup.kind === 'missile') {
      // Prize rocket inside the shared badge (see _drawPrizeBadge), so it
      // cannot be mistaken for an enemy projectile or the player's weapon.
      drawGlow(ctx, 0, 0, 48, '#ffcf6b', pulse);
      drawGlow(ctx, 0, 0, 26, '#fff3c4', pulse * 0.8);
      this._drawPrizeBadge(ctx, pickup);

      const wobble = Math.sin(pickup.phase) * 0.18;
      ctx.rotate(wobble);
      ctx.fillStyle = '#f4f8ff';
      ctx.strokeStyle = '#ffcf6b';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -22);
      ctx.lineTo(8, -5);
      ctx.lineTo(6, 9);
      ctx.lineTo(0, 17);
      ctx.lineTo(-6, 9);
      ctx.lineTo(-8, -5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ff7a3d';
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(-15, 12);
      ctx.lineTo(-6, 9);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(15, 12);
      ctx.lineTo(6, 9);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffd873';
      ctx.beginPath();
      ctx.ellipse(0, 9, 3, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Score core: a bright hexagonal star inside the shared badge.
      drawGlow(ctx, 0, 0, 44, '#ffd873', pulse);
      this._drawPrizeBadge(ctx, pickup);
      ctx.rotate(pickup.phase * 0.6);

      const gradient = ctx.createRadialGradient(0, 0, 2, 0, 0, 15);
      gradient.addColorStop(0, '#fffaf0');
      gradient.addColorStop(0.55, '#ffd873');
      gradient.addColorStop(1, '#ff8a3d');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 === 0 ? 15 : 9;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  _renderFloatingTexts(ctx) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '700 17px Consolas, monospace';
    for (const text of this.floatingTexts) {
      const alpha = Math.min(1, text.life / (text.maxLife * 0.6));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = text.color;
      ctx.shadowColor = text.color;
      ctx.shadowBlur = 12;
      ctx.fillText(text.value, text.x, text.y);
    }
    ctx.restore();
  }
}
