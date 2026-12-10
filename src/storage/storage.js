import { STORAGE_KEYS } from '../config/gameConfig.js';

const DEFAULT_RECORDS = Object.freeze({ best: 0, lastScore: 0, lastLevel: 1 });

/**
 * Language explicitly requested by the embedding portal (?lang=ru / ?lang=en).
 * Returns 'ru' | 'en' for a valid value, 'en' for a present-but-invalid one,
 * and null when the parameter is absent (callers then fall back further).
 */
export function langFromUrl() {
  try {
    const param = new URLSearchParams(window.location.search).get('lang');
    if (param === null) return null;
    const normalized = param.trim().toLowerCase();
    return normalized === 'ru' || normalized === 'en' ? normalized : 'en';
  } catch {
    return null;
  }
}

export function defaultSettings() {
  return {
    lang: 'en',
    music: true,
    sfx: true,
    musicVolume: 0.25,
    sfxVolume: 0.5,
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
  // Priority: ?lang= in the URL wins over the saved preference; without the
  // parameter the saved manual choice stands, otherwise English. The URL
  // value is deliberately not persisted here, so opening the game later
  // without the parameter returns to the saved/default language.
  const urlLang = langFromUrl();
  if (!stored) return { ...defaults, lang: urlLang ?? defaults.lang };

  return {
    lang: urlLang ?? (stored.lang === 'ru' || stored.lang === 'en' ? stored.lang : defaults.lang),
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
    musicVolume: clamp01(settings.musicVolume, 0.25),
    sfxVolume: clamp01(settings.sfxVolume, 0.5),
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

let sessionFullscreenConfirmedInMemory = false;

/** Drop the legacy one-time localStorage flag so old and new logic cannot conflict. */
export function clearLegacyFullscreenHintFlag() {
  try {
    localStorage.removeItem(STORAGE_KEYS.fullscreenHintSeen);
  } catch {
    // Storage may be unavailable; the session flag below still governs.
  }
}

/**
 * Whether the player already confirmed the mandatory fullscreen prompt in
 * this tab session. Uses sessionStorage (per-tab, cleared on close) with an
 * in-memory fallback when storage access is denied.
 */
export function hasConfirmedFullscreenPrompt() {
  if (sessionFullscreenConfirmedInMemory) return true;
  try {
    return sessionStorage.getItem(STORAGE_KEYS.sessionFullscreenConfirmed) === '1';
  } catch {
    return false;
  }
}

/** Record confirmation for this tab session only (never localStorage). */
export function markFullscreenPromptConfirmed() {
  sessionFullscreenConfirmedInMemory = true;
  try {
    sessionStorage.setItem(STORAGE_KEYS.sessionFullscreenConfirmed, '1');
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
