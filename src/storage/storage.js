import { STORAGE_KEYS } from '../config/gameConfig.js';

const DEFAULT_RECORDS = Object.freeze({ best: 0, lastScore: 0, lastLevel: 1 });

function detectLanguage() {
  try {
    const lang = (navigator.language || 'en').toLowerCase();
    return lang.startsWith('ru') ? 'ru' : 'en';
  } catch {
    return 'ru';
  }
}

export function defaultSettings() {
  return {
    lang: detectLanguage(),
    music: true,
    sfx: true,
    musicVolume: 0.45,
    sfxVolume: 0.7,
  };
}

function readJSON(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function clamp01(value, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(1, Math.max(0, num));
}

export function loadSettings() {
  const defaults = defaultSettings();
  const stored = readJSON(STORAGE_KEYS.settings);
  if (!stored) return { ...defaults };

  return {
    lang: stored.lang === 'ru' || stored.lang === 'en' ? stored.lang : defaults.lang,
    music: typeof stored.music === 'boolean' ? stored.music : defaults.music,
    sfx: typeof stored.sfx === 'boolean' ? stored.sfx : defaults.sfx,
    musicVolume: clamp01(stored.musicVolume, defaults.musicVolume),
    sfxVolume: clamp01(stored.sfxVolume, defaults.sfxVolume),
  };
}

export function saveSettings(settings) {
  return writeJSON(STORAGE_KEYS.settings, {
    lang: settings.lang,
    music: Boolean(settings.music),
    sfx: Boolean(settings.sfx),
    musicVolume: clamp01(settings.musicVolume, 0.45),
    sfxVolume: clamp01(settings.sfxVolume, 0.7),
  });
}

function sanitizeRecord(value, fallback = 0) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.floor(num);
}

export function loadRecords() {
  const stored = readJSON(STORAGE_KEYS.records);
  if (!stored) return { ...DEFAULT_RECORDS };
  return {
    best: sanitizeRecord(stored.best),
    lastScore: sanitizeRecord(stored.lastScore),
    lastLevel: Math.max(1, sanitizeRecord(stored.lastLevel, 1)),
  };
}

/** Whether the first-run fullscreen hint has already been dismissed. */
export function hasSeenFullscreenHint() {
  try {
    return localStorage.getItem(STORAGE_KEYS.fullscreenHintSeen) === '1';
  } catch {
    return false;
  }
}

/** Remember that the fullscreen hint was shown and dismissed. */
export function markFullscreenHintSeen() {
  try {
    localStorage.setItem(STORAGE_KEYS.fullscreenHintSeen, '1');
    return true;
  } catch {
    return false;
  }
}

/** Store the finished run and return the updated record set. */
export function recordResult(score, level) {
  const current = loadRecords();
  const safeScore = sanitizeRecord(score);
  const safeLevel = Math.max(1, sanitizeRecord(level, 1));
  const next = {
    best: Math.max(current.best, safeScore),
    lastScore: safeScore,
    lastLevel: safeLevel,
  };
  writeJSON(STORAGE_KEYS.records, next);
  return next;
}
