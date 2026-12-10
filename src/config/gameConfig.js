/**
 * COSMIC GALAXY — central gameplay configuration.
 * Every gameplay value that benefits from balancing lives here.
 */

export const VIEW = Object.freeze({ width: 1600, height: 900 });

export const PLAYER = Object.freeze({
  speedX: 560,
  speedY: 400,
  acceleration: 14,
  minYRatio: 0.66, // vertical movement is limited to the lower third of the field
  maxYOffset: 52,
  radius: 24,
  startLives: 5,
  maxLives: 9,
  respawnDelay: 0.8,
  invulnerability: 2.6,
  tiltMaxDeg: 13,
  tiltEase: 9,
  shipSize: 98,
});

/**
 * Arcade-style continue credits. A new session starts with five; spending one
 * resumes the run exactly where it ended (same level, same boss and its
 * remaining energy, same score, weapon and missiles) with a fresh set of
 * lives and a short shield.
 */
export const CONTINUE = Object.freeze({
  creditsPerSession: 5,
  livesOnContinue: 5,
  invulnerability: 3,
});

/** Three fixed cannon modes. Index 0 is mode 1. */
export const FIRE_MODES = Object.freeze([
  {
    id: 1,
    nameKey: 'hud.mode1',
    speed: 580,
    delay: 0.185,
    color: '#5feaff',
    trail: '#2a8cff',
    length: 26,
    width: 3.6,
    glow: 16,
  },
  {
    id: 2,
    nameKey: 'hud.mode2',
    speed: 800,
    delay: 0.105,
    color: '#8affd8',
    trail: '#19e0b0',
    length: 32,
    width: 4.1,
    glow: 21,
  },
  {
    id: 3,
    nameKey: 'hud.mode3',
    speed: 1080,
    delay: 0.042,
    color: '#ffd873',
    trail: '#ff8a3d',
    length: 40,
    width: 4.8,
    glow: 28,
  },
]);

export const FIRE = Object.freeze({
  killsForMode3: 5,
  bulletRadius: 7,
});

export const MISSILE = Object.freeze({
  spawnChance: 0.4,
  maxStock: 2,
  radius: 185,
  speed: 980,
  pickupFallSpeed: 155,
  pickupRadius: 38,
  detonateY: 140,
  radiusDamagePadding: 0.5,
  // Stowed rockets are drawn on both sides of the ship, clear of the hull.
  stowOffsetX: 64,
  stowOffsetY: 8,
});

/**
 * End-of-level boss configuration. Boss energy grows linearly with the level
 * number (100, 120, 140, ...) and never resets when the five boss types cycle.
 */
export const BOSS = Object.freeze({
  energyBase: 100,
  energyStep: 20,
  weaponDamage: Object.freeze([1, 1.4, 2]),
  missileDamage: 20,
  rewardBase: 2000,
  rewardStep: 500,
  // Every boss body is drawn at this scale, keeping all proportions intact.
  sizeScale: 1.55,
  hoverY: 300,
  swayAmplitude: 210,
  swaySpeed: 0.5,
  swaySpeedMax: 0.24,
  swayAmplitudeMax: 90,
  // Effective sway amplitude/speed ease towards their enraged targets over
  // this many seconds instead of snapping the moment the threshold crosses.
  swayBlendDuration: 1.2,
  edgePadding: 20,
  entranceDuration: 1.9,
  entranceStartY: -430,
  bitRadiusPadding: 4,
  // Attack pacing tightens slowly with the level number and when enraged.
  fireIntervalBase: 1.25,
  fireIntervalStep: 0.06,
  fireIntervalMin: 0.5,
  enrageThreshold: 0.35,
  enragePacing: 0.78,
  enrageSpeed: 1.08,
  bulletSpeedBase: 330,
  bulletSpeedStep: 16,
  bulletSpeedMax: 760,
  maxBullets: 96,
  bulletRadius: 6.5,
  extraShotPerTier: 0.7,
  maxExtraShots: 6,
  /*
   * Difficulty is authored per lap of five bosses. The first lap (levels 1-5)
   * is a calmer opening: fewer projectiles per volley, slower shots, slightly
   * longer pauses and slower burst sequences. The second lap keeps the full
   * pressure, and every lap after that ramps up from it.
   */
  lapLength: 5,
  // First lap modifiers.
  lapOneDensity: 0.66,
  lapOneSpeed: 0.82,
  lapOnePacing: 1.3,
  lapOneBurst: 1.25,
  lapOneExtraShotPerTier: 0.25,
  // Per-lap escalation applied from the third lap onwards.
  lapDensityStep: 0.07,
  lapSpeedStep: 0.05,
  lapPacingStep: 0.05,
  lapBurstStep: 0.06,
  lapExtraShotStep: 1,
  maxDensity: 1.2,
  maxSpeedScale: 1.15,
  minPacingScale: 0.86,
  minBurstScale: 0.82,
  maxLateExtraShots: 9,
  // Drops that appear on the field while the boss is alive.
  dropIntervalMin: 5.5,
  dropIntervalMax: 8.5,
  dropChance: 0.72,
  scoreDropValue: 5000,
  maxPickups: 3,
});

export const ENEMY_TYPES = Object.freeze({
  drone: {
    id: 'drone',
    points: 250,
    radius: 23,
    scale: 0.92,
    body: '#5fe7ff',
    wing: '#186cff',
    accent: '#9ff8ff',
    core: '#d6fdff',
    glow: 'rgba(95, 231, 255, 0.55)',
  },
  stinger: {
    id: 'stinger',
    points: 350,
    radius: 26,
    scale: 1,
    body: '#ff74e4',
    wing: '#7a2dff',
    accent: '#ffb8f4',
    core: '#ffe0fb',
    glow: 'rgba(255, 116, 228, 0.5)',
  },
  commander: {
    id: 'commander',
    points: 600,
    radius: 30,
    scale: 1.08,
    body: '#ffd06a',
    wing: '#ff6a3d',
    accent: '#fff0bd',
    core: '#fff8df',
    glow: 'rgba(255, 199, 94, 0.55)',
  },
});

export const FORMATION = Object.freeze({
  cols: 10,
  rows: 5,
  spacingX: 128,
  spacingY: 80,
  top: 118,
  arc: 7,
  rowTypes: ['commander', 'stinger', 'stinger', 'drone', 'drone'],
  entryDuration: 0.9,
  bobAmplitude: 6,
});

export const LEVELS = Object.freeze({
  introDuration: 1.5,
  clearDelay: 0.5,
  clearBannerDuration: 1.6,
  maxLevel: 20,
  scoreMultiplierStep: 0.1,
  scoreMultiplierCap: 12,
});

export const DIFFICULTY = Object.freeze({
  formationSwayBase: 0.44,
  formationSwayStep: 0.021,
  formationSwayMax: 0.86,
  formationAmpBase: 52,
  formationAmpStep: 3.2,
  formationAmpMax: 112,
  diveIntervalBase: 4.7,
  diveIntervalMin: 1.55,
  diveIntervalStep: 0.17,
  groupChanceBase: 0.28,
  groupChanceStep: 0.05,
  groupChanceMax: 0.72,
  diveDurationBase: 2.9,
  diveDurationJitter: 0.4,
  enemyFireBase: 1.75,
  enemyFireMin: 0.52,
  enemyFireStep: 0.066,
  enemyBulletSpeedBase: 255,
  enemyBulletSpeedStep: 14,
  enemyBulletSpeedMax: 480,
  maxEnemyBullets: 18,
  enemyBulletRadius: 5.5,
});

export const EXTRA_LIVES = Object.freeze({
  // A level yields roughly 23-28k points in the first levels and more later,
  // so the first bonus life should land within the opening levels rather than
  // after five perfect ones. The gaps widen afterwards, and every source of
  // score (kills, boss rewards, score pickups) feeds the same progression.
  thresholds: [50000, 125000, 225000, 350000, 500000],
  stepAfterLast: 150000,
});

/**
 * ONE UP bonus lives, dropped as physical pickups. Rare by design: the enemy
 * chance is per kill, and the per-level cap keeps even a lucky run from
 * farming more than two granted bonus lives in a single level.
 */
export const ONE_UP = Object.freeze({
  // 0.25% per enemy kill: with ~50 kills per level, an enemy drops ONE UP
  // in roughly one level out of eight.
  enemyDropChance: 0.0025,
  // 12% on the defeating blow and 2% per successful mid-fight drop roll
  // (the boss rolls on a timer, so repeated rolls still add up slowly).
  bossDropChanceOnDefeat: 0.12,
  bossDropsChance: 0.02,
  maxPerLevel: 2,
});

export const PARTICLES = Object.freeze({
  max: 900,
  maxRings: 24,
  explosionCount: 22,
  engineRate: 48,
});

export const TRANSITION = Object.freeze({
  deathSlowdown: 0.55,
});

export const STORAGE_KEYS = Object.freeze({
  settings: 'cosmic-galaxy.settings.v1',
  records: 'cosmic-galaxy.records.v1',
  // Legacy one-time flag key; kept only so it can be removed on boot.
  fullscreenHintSeen: 'cosmic-galaxy.fullscreenHintSeen.v1',
  // Per-session confirmation of the mandatory fullscreen prompt (sessionStorage).
  sessionFullscreenConfirmed: 'cosmic-galaxy.fullscreenPromptConfirmed.session.v1',
});
