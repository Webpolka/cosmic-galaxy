import './styles/main.css';

import { AudioManager } from './audio/AudioManager.js';
import { Game } from './core/Game.js';
import { I18n } from './i18n/I18n.js';
import {
  hasSeenFullscreenHint,
  loadRecords,
  loadSettings,
  markFullscreenHintSeen,
  recordResult,
  saveSettings,
} from './storage/storage.js';
import { AmbientBackground } from './ui/AmbientBackground.js';
import { HUD } from './ui/HUD.js';
import { Toasts } from './ui/Toasts.js';
import { isDesktopDevice } from './utils/device.js';
import { formatNumber } from './utils/math.js';

const settings = loadSettings();
const i18n = new I18n(settings.lang);
const audio = new AudioManager(settings);
let records = loadRecords();

const hud = new HUD({ i18n });
hud.setBest(records.best);

const toasts = new Toasts(document.getElementById('toasts'), i18n);
const ambient = new AmbientBackground(document.getElementById('ambient-canvas'));

const pauseOverlay = document.getElementById('pause-overlay');
const levelCompleteOverlay = document.getElementById('level-complete-overlay');
const levelCompleteTitle = document.getElementById('level-complete-title');
const levelCompleteScore = document.getElementById('level-complete-score');
const levelCompleteMissiles = document.getElementById('level-complete-missiles');
const nextLevelButton = document.getElementById('btn-next-level');
const nextLevelLabel = nextLevelButton.querySelector('span');
const screenElements = {
  menu: document.getElementById('screen-menu'),
  game: document.getElementById('screen-game'),
  gameover: document.getElementById('screen-gameover'),
  mobile: document.getElementById('screen-mobile'),
};

const menuBest = document.getElementById('menu-best');
const menuLast = document.getElementById('menu-last');
const goScore = document.getElementById('go-score');
const goBest = document.getElementById('go-best');
const goLevel = document.getElementById('go-level');
const newRecordBadge = document.getElementById('new-record-badge');
const continueBlock = document.getElementById('continue-block');
const continueLabel = document.getElementById('continue-label');
const continueButton = document.getElementById('btn-continue');
const continueHint = document.getElementById('continue-hint');
const settingsOverlay = document.getElementById('settings-overlay');
const modalMusicToggle = document.getElementById('modal-toggle-music');
const modalSfxToggle = document.getElementById('modal-toggle-sfx');
const modalMusicState = document.getElementById('modal-music-state');
const modalSfxState = document.getElementById('modal-sfx-state');
const modalMusicVolume = document.getElementById('modal-music-volume');
const modalSfxVolume = document.getElementById('modal-sfx-volume');
const modalMusicVolumeValue = document.getElementById('modal-music-volume-value');
const modalSfxVolumeValue = document.getElementById('modal-sfx-volume-value');
const modalFullscreenState = document.getElementById('modal-fullscreen-state');
const modalFullscreenToggle = document.getElementById('modal-toggle-fullscreen');
const fullscreenHintOverlay = document.getElementById('fullscreen-hint-overlay');
const fullscreenHintDismissButton = document.getElementById('btn-fullscreen-hint-dismiss');
const fullscreenHintGoButton = document.getElementById('btn-fullscreen-hint-go');

const game = new Game({
  canvas: document.getElementById('game-canvas'),
  hud,
  audio,
  i18n,
  notify: (kind) => toasts.show(kind),
  onGameOver: handleGameOver,
  onLevelComplete: handleLevelComplete,
});

let currentScreen = 'menu';
let screenBeforeMobile = 'menu';
let resizeTimer = 0;
let fullscreenHintHandled = hasSeenFullscreenHint();


/* ------------------------------ screens -------------------------------- */

function setScreen(name) {
  currentScreen = name;
  for (const [key, element] of Object.entries(screenElements)) {
    element.classList.toggle('is-active', key === name);
    element.setAttribute('aria-hidden', key === name ? 'false' : 'true');
  }
  ambient.setActive(name === 'menu' || name === 'gameover');
  if (name === 'game') game.resize();
}

function handleDeviceChange() {
  const desktop = isDesktopDevice();
  if (!desktop) {
    if (currentScreen !== 'mobile') {
      if (currentScreen === 'game' && game.isRunning) {
        screenBeforeMobile = 'game';
        game.pause();
        pauseOverlay.hidden = true;
      } else {
        screenBeforeMobile = currentScreen;
      }
      setScreen('mobile');
    }
    return;
  }

  if (currentScreen === 'mobile') {
    if (screenBeforeMobile === 'game' && game.isRunning) {
      setScreen('game');
      if (game.isPaused) pauseOverlay.hidden = false;
    } else {
      setScreen('menu');
    }
  }
}

function showMenu() {
  pauseOverlay.hidden = true;
  settingsOverlay.hidden = true;
  fullscreenHintOverlay.hidden = true;
  levelCompleteOverlay.hidden = true;
  game.stop();
  setScreen('menu');
  updateRecordLabels();
  audio.resumeMusic();
}

/* ------------------------------ language -------------------------------- */

function syncLanguageButtons() {
  document.querySelectorAll('.lang-switch').forEach((group) => {
    group.dataset.lang = settings.lang;
  });
  document.querySelectorAll('[data-lang]').forEach((button) => {
    const active = button.dataset.lang === settings.lang;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

function setLanguage(lang) {
  if (currentScreen === 'mobile') return;
  if (lang !== 'ru' && lang !== 'en') return;
  if (lang === settings.lang) return;

  audio.unlock();
  audio.play('menu');
  settings.lang = lang;
  saveSettings(settings);
  i18n.setLang(lang);
  syncLanguageButtons();
  syncSettingsControls();
  updateRecordLabels();
  hud.refreshLang();
  hud.setBest(records.best);
  renderLevelComplete();
}

document.querySelectorAll('[data-lang]').forEach((button) => {
  button.addEventListener('click', () => setLanguage(button.dataset.lang));
});

/* ------------------------------ settings -------------------------------- */

function updateSliderFill(input) {
  const min = Number(input.min) || 0;
  const max = Number(input.max) || 100;
  const value = Number(input.value);
  const percent = max > min ? ((value - min) / (max - min)) * 100 : 0;
  input.style.setProperty('--fill', `${percent}%`);
}

function syncSettingsControls() {
  modalMusicToggle.setAttribute('aria-checked', String(settings.music));
  modalSfxToggle.setAttribute('aria-checked', String(settings.sfx));
  modalMusicState.textContent = i18n.t(settings.music ? 'settings.on' : 'settings.off');
  modalSfxState.textContent = i18n.t(settings.sfx ? 'settings.on' : 'settings.off');
  modalMusicVolume.value = String(Math.round(settings.musicVolume * 100));
  modalSfxVolume.value = String(Math.round(settings.sfxVolume * 100));
  modalMusicVolumeValue.textContent = `${modalMusicVolume.value}%`;
  modalSfxVolumeValue.textContent = `${modalSfxVolume.value}%`;
  updateSliderFill(modalMusicVolume);
  updateSliderFill(modalSfxVolume);
  syncLanguageButtons();
}

function isFullscreen() {
  return Boolean(document.fullscreenElement);
}

function syncFullscreenControls() {
  const active = isFullscreen();
  document.getElementById('icon-fullscreen-enter').hidden = active;
  document.getElementById('icon-fullscreen-exit').hidden = !active;
  document.getElementById('btn-hud-fullscreen')?.setAttribute('aria-pressed', String(active));
  modalFullscreenToggle.setAttribute('aria-checked', String(active));
  modalFullscreenState.textContent = i18n.t(active ? 'settings.on' : 'settings.off');
}

async function toggleFullscreen() {
  try {
    if (isFullscreen()) {
      await document.exitFullscreen();
    } else {
      await enterFullscreen();
    }
  } catch (error) {
    console.warn('Fullscreen toggle failed', error);
  } finally {
    syncFullscreenControls();
  }
}

/** Request fullscreen; rejects when the browser denies the transition. */
function enterFullscreen() {
  const root = document.documentElement;
  const request = root.requestFullscreen
    || root.webkitRequestFullscreen
    || root.mozRequestFullScreen
    || root.msRequestFullscreen;
  if (typeof request !== 'function') {
    return Promise.reject(new Error('Fullscreen API is not available'));
  }
  try {
    const result = request.call(root);
    return result && typeof result.catch === 'function' ? result : Promise.resolve();
  } catch (error) {
    return Promise.reject(error);
  }
}

document.addEventListener('fullscreenchange', syncFullscreenControls);

modalFullscreenToggle.addEventListener('click', toggleFullscreen);
document.getElementById('btn-hud-fullscreen')?.addEventListener('click', toggleFullscreen);
document.getElementById('btn-hud-pause')?.addEventListener('click', () => {
  if (currentScreen !== 'game') return;
  if (game.isPaused) resumeGame();
  else pauseGame();
});

let settingsTrigger = null;

function openSettingsModal(trigger) {
  if (!settingsOverlay.hidden) return;
  settingsTrigger = trigger ?? null;
  if (currentScreen === 'game' && game.isRunning && !game.isPaused) {
    game.pause();
  }
  pauseOverlay.hidden = true;
  settingsOverlay.hidden = false;
  syncSettingsControls();
  syncFullscreenControls();
  document.getElementById('btn-settings-close')?.focus();
}

function closeSettingsModal() {
  if (settingsOverlay.hidden) return;
  settingsOverlay.hidden = true;
  if (currentScreen === 'game' && game.isPaused) {
    pauseOverlay.hidden = false;
  }
  const target = settingsTrigger;
  settingsTrigger = null;
  if (target && document.contains(target)) target.focus();
}

document.getElementById('btn-hud-settings')?.addEventListener('click', (event) => {
  openSettingsModal(event.currentTarget);
});
document.getElementById('btn-settings-close')?.addEventListener('click', closeSettingsModal);
settingsOverlay.addEventListener('click', (event) => {
  if (event.target === settingsOverlay || event.target.classList.contains('overlay__backdrop')) closeSettingsModal();
});

modalMusicToggle.addEventListener('click', () => {
  settings.music = !settings.music;
  saveSettings(settings);
  audio.unlock();
  audio.applySettings(settings);
  if (settings.music) audio.startMusic();
  audio.play('menu');
  syncSettingsControls();
});

modalSfxToggle.addEventListener('click', () => {
  settings.sfx = !settings.sfx;
  saveSettings(settings);
  audio.unlock();
  audio.applySettings(settings);
  audio.play('menu');
  syncSettingsControls();
});

modalMusicVolume.addEventListener('input', () => {
  settings.musicVolume = Number(modalMusicVolume.value) / 100;
  saveSettings(settings);
  modalMusicVolumeValue.textContent = `${modalMusicVolume.value}%`;
  updateSliderFill(modalMusicVolume);
  audio.applySettings(settings);
});

modalSfxVolume.addEventListener('input', () => {
  settings.sfxVolume = Number(modalSfxVolume.value) / 100;
  saveSettings(settings);
  modalSfxVolumeValue.textContent = `${modalSfxVolume.value}%`;
  updateSliderFill(modalSfxVolume);
  audio.applySettings(settings);
});


/* ------------------------------- records -------------------------------- */

function updateRecordLabels() {
  menuBest.textContent = formatNumber(records.best, i18n.lang);
  menuLast.textContent = formatNumber(records.lastScore, i18n.lang);
}

/* ----------------------- first-run fullscreen hint ----------------------- */

function showFullscreenHint() {
  fullscreenHintOverlay.hidden = false;
  fullscreenHintGoButton.focus();
}

function closeFullscreenHintAndStart() {
  fullscreenHintOverlay.hidden = true;
  fullscreenHintHandled = true;
  markFullscreenHintSeen();
  void startGame();
}

async function requestFullscreenFromHint() {
  if (fullscreenHintGoButton.disabled) return;
  fullscreenHintGoButton.disabled = true;
  try {
    await enterFullscreen();
    closeFullscreenHintAndStart();
  } catch (error) {
    // Browsers can deny the transition (e.g. permissions policy or an
    // iframe without allowfullscreen). Keep the hint open so the player
    // can still dismiss it with GOT IT and play in a window.
    console.warn('Fullscreen request failed', error);
  } finally {
    fullscreenHintGoButton.disabled = false;
    syncFullscreenControls();
  }
}

fullscreenHintDismissButton.addEventListener('click', closeFullscreenHintAndStart);
fullscreenHintGoButton.addEventListener('click', requestFullscreenFromHint);

/* -------------------------------- flow ---------------------------------- */

async function startGame() {
  if (!fullscreenHintHandled && !fullscreenHintOverlay.hidden) return;
  pauseOverlay.hidden = true;
  settingsOverlay.hidden = true;
  levelCompleteOverlay.hidden = true;
  lastCompletion = null;
  await audio.unlock();
  audio.startMusic();
  toasts.clear();
  setScreen('game');
  game.start();
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

/** Entry point for the menu Play and game-over Retry buttons. */
async function requestStartGame() {
  if (!fullscreenHintHandled && !fullscreenHintOverlay.hidden) return;
  if (!fullscreenHintHandled && !isFullscreen()) {
    showFullscreenHint();
    return;
  }
  if (!fullscreenHintHandled) {
    // Already fullscreen (e.g. enabled in Settings): the hint is moot.
    fullscreenHintHandled = true;
    markFullscreenHintSeen();
  }
  await startGame();
}

function pauseGame() {
  if (currentScreen !== 'game' || !game.isRunning || game.isPaused) return;
  if (!game.pause()) return;
  pauseOverlay.hidden = false;
  document.getElementById('btn-resume')?.focus();
}

function resumeGame() {
  if (pauseOverlay.hidden) return;
  pauseOverlay.hidden = true;
  game.resume();
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

function restartGame() {
  pauseOverlay.hidden = true;
  levelCompleteOverlay.hidden = true;
  toasts.clear();
  game.restart();
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

/* --------------------------- level complete ----------------------------- */

let lastCompletion = null;

function renderLevelComplete() {
  if (!lastCompletion) return;
  const { level, score, missiles, maxMissiles } = lastCompletion;
  levelCompleteTitle.textContent = i18n.t('levelComplete.title', { level });
  levelCompleteScore.textContent = formatNumber(score, i18n.lang);
  levelCompleteMissiles.textContent = `${missiles} / ${maxMissiles}`;
  nextLevelLabel.textContent = i18n.t('levelComplete.next', { level: level + 1 });
}

function handleLevelComplete(payload) {
  lastCompletion = payload;
  // Hold the simulation for the victory modal without pausing the music:
  // the track keeps playing over the modal and into the next level.
  game.suspendForModal();
  pauseOverlay.hidden = true;
  settingsOverlay.hidden = true;
  renderLevelComplete();
  levelCompleteOverlay.hidden = false;
  nextLevelButton.focus();
}

function startNextLevel() {
  if (levelCompleteOverlay.hidden) return;
  levelCompleteOverlay.hidden = true;
  lastCompletion = null;
  game.continueToNextLevel();
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

function renderContinueState(continuesLeft, final) {
  const available = !final && continuesLeft > 0;
  continueBlock.hidden = !available;
  continueButton.disabled = !available;
  continueLabel.textContent = i18n.t('gameover.continue', { count: Math.max(0, continuesLeft) });
  continueHint.hidden = continuesLeft !== 1 || !available;
}

function handleGameOver({ score, level, continuesLeft = 0, final = false }) {
  levelCompleteOverlay.hidden = true;
  lastCompletion = null;
  const previousBest = records.best;
  records = recordResult(score, level);
  hud.setBest(records.best);
  updateRecordLabels();

  goScore.textContent = formatNumber(score, i18n.lang);
  goBest.textContent = formatNumber(records.best, i18n.lang);
  goLevel.textContent = String(level);
  newRecordBadge.hidden = !(score > previousBest && score > 0);
  renderContinueState(continuesLeft, final);
  toasts.clear();
  pauseOverlay.hidden = true;
  setScreen('gameover');
  if (!final && continuesLeft > 0) continueButton.focus();
}

function continueGame() {
  if (!game.continueFromGameOver()) return;
  setScreen('game');
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

/* ------------------------------- buttons -------------------------------- */

document.getElementById('btn-play').addEventListener('click', requestStartGame);
document.getElementById('btn-settings').addEventListener('click', (event) => {
  audio.unlock();
  audio.play('menu');
  openSettingsModal(event.currentTarget);
});
document.getElementById('btn-resume').addEventListener('click', resumeGame);
document.getElementById('btn-restart').addEventListener('click', restartGame);
document.getElementById('btn-pause-menu').addEventListener('click', () => {
  audio.play('menu');
  showMenu();
});
document.getElementById('btn-retry').addEventListener('click', requestStartGame);
continueButton.addEventListener('click', continueGame);
document.getElementById('btn-next-level').addEventListener('click', startNextLevel);
document.getElementById('btn-gameover-menu').addEventListener('click', () => {
  audio.play('menu');
  showMenu();
});

/* ------------------------------ keyboard -------------------------------- */

window.addEventListener('keydown', (event) => {
  if (event.code !== 'Escape' || event.repeat) return;
  if (!settingsOverlay.hidden) {
    closeSettingsModal();
    return;
  }
  if (currentScreen !== 'game') return;
  if (game.isPaused) resumeGame();
  else pauseGame();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && currentScreen === 'game' && game.isRunning && !game.isPaused) {
    pauseGame();
  }
});

/* ------------------------------- device --------------------------------- */

window.addEventListener('resize', () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(handleDeviceChange, 160);
});

/* -------------------------------- audio --------------------------------- */

const unlockAudio = () => {
  audio.unlock();
};
window.addEventListener('pointerdown', unlockAudio, { once: true });
window.addEventListener('keydown', unlockAudio, { once: true });

/* -------------------------------- boot ---------------------------------- */


syncLanguageButtons();
syncSettingsControls();
syncFullscreenControls();
updateRecordLabels();

if (isDesktopDevice()) {
  setScreen('menu');
} else {
  screenBeforeMobile = 'menu';
  setScreen('mobile');
}
