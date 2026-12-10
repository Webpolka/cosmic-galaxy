import {
  DIFFICULTY,
  FORMATION,
  LEVELS,
  MISSILE,
  VIEW,
} from '../config/gameConfig.js';
import { clamp, easeOutCubic, pick, rand } from '../utils/math.js';
import { Enemy } from './Enemy.js';

/**
 * One wave: builds the classic grid, animates its sway, launches dive attacks
 * and schedules aimed enemy fire. Difficulty ramps with the level number and
 * is capped so the game stays playable.
 */
export class Level {
  constructor(game, number) {
    this.game = game;
    this.number = number;
    const scaled = Math.min(number, LEVELS.maxLevel);
    const steps = scaled - 1;

    this.swaySpeed = Math.min(
      DIFFICULTY.formationSwayBase + steps * DIFFICULTY.formationSwayStep,
      DIFFICULTY.formationSwayMax
    );
    this.swayAmplitude = Math.min(
      DIFFICULTY.formationAmpBase + steps * DIFFICULTY.formationAmpStep,
      DIFFICULTY.formationAmpMax
    );
    this.diveInterval = Math.max(
      DIFFICULTY.diveIntervalMin,
      DIFFICULTY.diveIntervalBase - steps * DIFFICULTY.diveIntervalStep
    );
    this.groupChance = Math.min(
      DIFFICULTY.groupChanceMax,
      DIFFICULTY.groupChanceBase + steps * DIFFICULTY.groupChanceStep
    );
    this.enemyFireInterval = Math.max(
      DIFFICULTY.enemyFireMin,
      DIFFICULTY.enemyFireBase - steps * DIFFICULTY.enemyFireStep
    );
    this.enemyBulletSpeed = Math.min(
      DIFFICULTY.enemyBulletSpeedMax,
      DIFFICULTY.enemyBulletSpeedBase + steps * DIFFICULTY.enemyBulletSpeedStep
    );

    this.formation = {
      x: VIEW.width / 2,
      y: FORMATION.top,
      time: rand(0, 12),
    };

    this.enemies = [];
    this.aliveCount = 0;
    this.pendingDives = [];
    this.state = 'intro';
    this.timer = LEVELS.introDuration;
    this.entryProgress = 0;
    this.diveTimer = 1.8;
    this.fireTimer = 1.1;
    this.missileCarrier = null;

    this._buildFormation();
    this._assignMissileCarrier();
  }

  _buildFormation() {
    let id = 0;
    for (let row = 0; row < FORMATION.rows; row += 1) {
      const typeId = FORMATION.rowTypes[row] ?? 'drone';
      for (let col = 0; col < FORMATION.cols; col += 1) {
        this.enemies.push(new Enemy(this, typeId, col, row, id));
        this.aliveCount += 1;
        id += 1;
      }
    }
  }

  _assignMissileCarrier() {
    if (Math.random() >= MISSILE.spawnChance) return;
    const carrier = pick(this.enemies);
    carrier.hasMissile = true;
    this.missileCarrier = carrier;
  }

  get cleared() {
    return this.aliveCount <= 0;
  }

  slotPosition(enemy) {
    return {
      x: this.formation.x + enemy.offsetX,
      y: this.formation.y + enemy.offsetY,
    };
  }

  /** Mark an enemy destroyed exactly once and return whether it was valid. */
  markDestroyed(enemy) {
    if (!enemy || !enemy.alive) return false;
    enemy.alive = false;
    enemy.state = 'dead';
    this.aliveCount = Math.max(0, this.aliveCount - 1);
    return true;
  }

  update(dt) {
    if (this.state === 'intro') {
      this.timer -= dt;
      this.entryProgress = clamp(1 - this.timer / LEVELS.introDuration, 0, 1);
      if (this.timer <= 0) {
        this.state = 'active';
        this.entryProgress = 1;
        this.diveTimer = 1.5;
        this.fireTimer = 1.2;
      }
    }

    this.formation.time += dt;
    this.formation.x =
      VIEW.width / 2 + Math.sin(this.formation.time * this.swaySpeed) * this.swayAmplitude;
    this.formation.y =
      FORMATION.top +
      Math.sin(this.formation.time * 1.35) * FORMATION.bobAmplitude +
      (this.state === 'intro' ? -(1 - easeOutCubic(this.entryProgress)) * 430 : 0);

    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      if (enemy.state === 'formation') {
        enemy.placeAtFormation(this.formation);
      } else {
        enemy.update(dt);
      }
    }

    this._updatePendingDives(dt);

    if (this.state === 'active' && this.aliveCount > 0) {
      this._updateAttacks(dt);
      this._updateEnemyFire(dt);
    }
  }

  _updatePendingDives(dt) {
    for (let i = this.pendingDives.length - 1; i >= 0; i -= 1) {
      const pending = this.pendingDives[i];
      pending.delay -= dt;
      if (pending.delay <= 0) {
        this.pendingDives.splice(i, 1);
        if (pending.enemy.alive && pending.enemy.state === 'formation') {
          this._launchDive(pending.enemy);
        }
      }
    }
  }

  _updateAttacks(dt) {
    this.diveTimer -= dt;
    if (this.diveTimer > 0) return;

    this.diveTimer = this.diveInterval * rand(0.82, 1.24);
    const group = Math.random() < this.groupChance;
    const count = group ? 3 : 1;
    const attackers = this._selectAttackers(count);

    attackers.forEach((enemy, index) => {
      this.pendingDives.push({ enemy, delay: index * 0.17 });
    });
  }

  _selectAttackers(count) {
    const available = this.enemies.filter(
      (enemy) =>
        enemy.alive &&
        enemy.state === 'formation' &&
        !this.pendingDives.some((pending) => pending.enemy === enemy)
    );
    if (available.length === 0) return [];

    const result = [];
    const pool = [...available];
    while (result.length < count && pool.length > 0) {
      // Favor the lower rows and the formation edges, like a classic arcade dive.
      const weights = pool.map((enemy) => {
        const rowWeight = 1 + enemy.row * 0.18;
        const edgeWeight = enemy.col <= 1 || enemy.col >= FORMATION.cols - 2 ? 1.5 : 1;
        return rowWeight * edgeWeight;
      });
      const total = weights.reduce((sum, value) => sum + value, 0);
      let roll = Math.random() * total;
      let chosen = pool.length - 1;
      for (let i = 0; i < pool.length; i += 1) {
        roll -= weights[i];
        if (roll <= 0) {
          chosen = i;
          break;
        }
      }
      result.push(pool[chosen]);
      pool.splice(chosen, 1);
    }
    return result;
  }

  _launchDive(enemy) {
    const player = this.game.player;
    const start = { x: enemy.x, y: enemy.y };
    const side = Math.random() < 0.5 ? -1 : 1;
    const targetX = clamp(player.x + rand(-170, 170), 100, VIEW.width - 100);
    const path = {
      p0: start,
      p1: { x: start.x + side * rand(150, 260), y: start.y + rand(40, 140) },
      p2: { x: targetX + side * rand(60, 190), y: rand(VIEW.height * 0.58, VIEW.height * 0.78) },
      p3: { x: targetX, y: VIEW.height + 110 },
    };
    const duration = DIFFICULTY.diveDurationBase + rand(-DIFFICULTY.diveDurationJitter, DIFFICULTY.diveDurationJitter);
    enemy.startDive(path, duration);
    this.game.audio.play('dive');
  }

  _updateEnemyFire(dt) {
    this.fireTimer -= dt;
    if (this.fireTimer > 0) return;

    this.fireTimer = this.enemyFireInterval * rand(0.8, 1.25);
    if (!this.game.player.alive) return;

    const shooters = this.enemies.filter(
      (enemy) =>
        enemy.alive &&
        (enemy.state === 'formation' || enemy.state === 'return') &&
        enemy.y > 40 &&
        enemy.y < VIEW.height * 0.62
    );
    if (shooters.length === 0) return;
    this._fireAimed(pick(shooters), 0.11);
  }

  enemyDiveShot(enemy) {
    if (!this.game.player.alive || this.state !== 'active') return;
    this._fireAimed(enemy, 0.16);
  }

  _fireAimed(enemy, spread) {
    if (this.game.enemyBullets.length >= DIFFICULTY.maxEnemyBullets) return;
    const player = this.game.player;
    if (!player.alive) return;

    const angle = Math.atan2(player.y - enemy.y, player.x - enemy.x) + rand(-spread, spread);
    const speed = this.enemyBulletSpeed;
    this.game.spawnEnemyBullet(
      enemy.x + Math.cos(angle) * (enemy.radius + 6),
      enemy.y + Math.sin(angle) * (enemy.radius + 6),
      Math.cos(angle) * speed,
      Math.sin(angle) * speed
    );
    this.game.audio.play('enemyShot');
  }
}
