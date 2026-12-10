import { VIEW } from '../config/gameConfig.js';

const PREVENT_DEFAULT = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Space',
]);

/**
 * Keyboard + mouse state tracker. Movement and fire are polled, the missile
 * is edge-triggered, Escape is reported separately so the application can
 * own pause navigation.
 *
 * The mouse lives on the game canvas only: moving over it drives the ship
 * (pointer target is converted to logical coordinates by the Game), holding
 * the left button fires exactly like holding Space, and the right button
 * launches the missile through the same callback as the Ctrl key.
 */
export class Input {
  constructor({ onMissile, onPause, canvas } = {}) {
    this.down = new Set();
    this.onMissile = onMissile ?? null;
    this.onPause = onPause ?? null;
    this.canvas = canvas ?? null;
    this.pointerTarget = null; // {x, y} in canvas client pixels
    this.pointerOverCanvas = false;
    this.mouseFire = false;

    this._handleKeyDown = this._handleKeyDown.bind(this);
    this._handleKeyUp = this._handleKeyUp.bind(this);
    this._handleBlur = this._handleBlur.bind(this);
    this._handlePointerMove = this._handlePointerMove.bind(this);
    this._handlePointerDown = this._handlePointerDown.bind(this);
    this._handlePointerUp = this._handlePointerUp.bind(this);
    this._handlePointerLeave = this._handlePointerLeave.bind(this);
    this._handleContextMenu = this._handleContextMenu.bind(this);

    window.addEventListener('keydown', this._handleKeyDown);
    window.addEventListener('keyup', this._handleKeyUp);
    window.addEventListener('blur', this._handleBlur);
    if (this.canvas) {
      this.canvas.addEventListener('pointermove', this._handlePointerMove);
      this.canvas.addEventListener('pointerdown', this._handlePointerDown);
      this.canvas.addEventListener('pointerup', this._handlePointerUp);
      this.canvas.addEventListener('pointerleave', this._handlePointerLeave);
      this.canvas.addEventListener('contextmenu', this._handleContextMenu);
    }
  }

  _handleKeyDown(event) {
    if (PREVENT_DEFAULT.has(event.code)) event.preventDefault();

    if (event.code === 'Escape') {
      if (!event.repeat) this.onPause?.();
      return;
    }

    const wasDown = this.down.has(event.code);
    this.down.add(event.code);

    if (!wasDown && (event.code === 'ControlLeft' || event.code === 'ControlRight')) {
      this.onMissile?.();
    }
  }

  _handleKeyUp(event) {
    this.down.delete(event.code);
  }

  _handleBlur() {
    this.down.clear();
    this.mouseFire = false;
  }

  /* ------------------------------ mouse --------------------------------- */

  _updatePointerTarget(event) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerTarget = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    this.pointerOverCanvas = true;
  }

  _handlePointerMove(event) {
    this._updatePointerTarget(event);
  }

  _handlePointerDown(event) {
    this._updatePointerTarget(event);
    if (event.button === 0) {
      this.mouseFire = true;
    } else if (event.button === 2) {
      this.onMissile?.();
    }
  }

  _handlePointerUp(event) {
    if (event.button === 0) this.mouseFire = false;
  }

  _handlePointerLeave() {
    this.pointerOverCanvas = false;
    // Keep the last target so the ship waits (does not jump) while the cursor
    // is away; firing stops until the cursor is back over the canvas.
    this.mouseFire = false;
  }

  _handleContextMenu(event) {
    event.preventDefault();
  }

  isDown(code) {
    return this.down.has(code);
  }

  get left() {
    return this.down.has('ArrowLeft') || this.down.has('KeyA');
  }

  get right() {
    return this.down.has('ArrowRight') || this.down.has('KeyD');
  }

  get up() {
    return this.down.has('ArrowUp') || this.down.has('KeyW');
  }

  get downKey() {
    return this.down.has('ArrowDown') || this.down.has('KeyS');
  }

  get fire() {
    return this.down.has('Space') || this.mouseFire;
  }

  /** Converts the tracked canvas-space pointer position into logical view coordinates. */
  pointerTargetInView() {
    if (!this.canvas || !this.pointerTarget) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return null;
    return {
      x: (this.pointerTarget.x / rect.width) * VIEW.width,
      y: (this.pointerTarget.y / rect.height) * VIEW.height,
      overCanvas: this.pointerOverCanvas,
    };
  }

  clear() {
    this.down.clear();
    this.mouseFire = false;
  }

  destroy() {
    window.removeEventListener('keydown', this._handleKeyDown);
    window.removeEventListener('keyup', this._handleKeyUp);
    window.removeEventListener('blur', this._handleBlur);
    if (this.canvas) {
      this.canvas.removeEventListener('pointermove', this._handlePointerMove);
      this.canvas.removeEventListener('pointerdown', this._handlePointerDown);
      this.canvas.removeEventListener('pointerup', this._handlePointerUp);
      this.canvas.removeEventListener('pointerleave', this._handlePointerLeave);
      this.canvas.removeEventListener('contextmenu', this._handleContextMenu);
    }
  }
}
