import type { Vec2 } from '../core/types';

export interface JoystickVisualState {
  active: boolean;
  originX: number;
  originY: number;
  knobX: number;
  knobY: number;
  radius: number;
  intensity: number;
}

export interface ControlInputState {
  turn: number;
  forward: number;
}

export interface InputCallbacks {
  onSelectCard: (index: 0 | 1 | 2) => void;
  onReroll: () => void;
  onRefugeBurst: () => void;
  onTogglePause: () => void;
  onDodge?: (dirX: number, dirY: number) => void;
  onJump?: () => void;
}

const DEADZONE_PX = 8;
const MAX_RADIUS_PX = 56;
const FLICK_MAX_MS = 220;
const FLICK_MIN_DIST_PX = 38;

const MOVE_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

const PREVENT_DEFAULT_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
]);

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export class InputManager {
  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: InputCallbacks;

  private readonly pressedKeys = new Set<string>();
  private activePointerId: number | null = null;
  private pointerStartTime = 0;
  private originX = 0;
  private originY = 0;
  private knobX = 0;
  private knobY = 0;
  private stickVecX = 0;
  private stickVecY = 0;
  private stickIntensity = 0;

  private lastNonZeroDir: Vec2 = { x: 0, y: -1 };
  private pendingDodge: Vec2 | null = null;
  private jumpBufferTimer = 0;
  private stickJumpLatched = false;
  private destroyed = false;

  constructor(canvas: HTMLCanvasElement, callbacks: InputCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.canvas.style.touchAction = 'none';
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointercancel', this.handlePointerCancel);
    this.canvas.addEventListener('lostpointercapture', this.handlePointerCancel);

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
  }

  getMoveVector(): Vec2 {
    let kx = 0;
    let ky = 0;
    if (this.pressedKeys.has('KeyA') || this.pressedKeys.has('ArrowLeft')) kx -= 1;
    if (this.pressedKeys.has('KeyD') || this.pressedKeys.has('ArrowRight')) kx += 1;
    if (this.pressedKeys.has('KeyW') || this.pressedKeys.has('ArrowUp')) ky -= 1;
    if (this.pressedKeys.has('KeyS') || this.pressedKeys.has('ArrowDown')) ky += 1;

    if (kx !== 0 && ky !== 0) {
      const invLen = 1 / Math.hypot(kx, ky);
      kx *= invLen;
      ky *= invLen;
    }

    let x = kx + this.stickVecX;
    let y = ky + this.stickVecY;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }

    if (len > 0.001) {
      const inv = 1 / Math.hypot(x, y);
      this.lastNonZeroDir = { x: x * inv, y: y * inv };
    }

    return { x, y };
  }

  getControlInput(): ControlInputState {
    let kTurn = 0;
    if (this.pressedKeys.has('KeyA') || this.pressedKeys.has('ArrowLeft')) kTurn -= 1;
    if (this.pressedKeys.has('KeyD') || this.pressedKeys.has('ArrowRight')) kTurn += 1;

    const kForward = this.pressedKeys.has('KeyW') || this.pressedKeys.has('ArrowUp') ? 1 : 0;

    const stickTurn = Math.abs(this.stickVecX) > 0.08 ? this.stickVecX : 0;
    const stickForward = this.stickVecY < -0.16 ? Math.min(1, (-this.stickVecY - 0.16) / 0.84) : 0;

    const turn = Math.max(-1, Math.min(1, kTurn + stickTurn));
    const forward = Math.max(0, Math.min(1, kForward + stickForward));
    return { turn, forward };
  }

  tickJumpBuffer(dt: number): void {
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }
  }

  hasBufferedJump(): boolean {
    return this.jumpBufferTimer > 0;
  }

  consumeJump(): boolean {
    if (this.jumpBufferTimer <= 0) return false;
    this.jumpBufferTimer = 0;
    return true;
  }

  triggerManualJump(): void {
    this.queueJump();
  }

  consumeDodge(): Vec2 | null {
    const dodge = this.pendingDodge;
    this.pendingDodge = null;
    return dodge;
  }

  triggerManualDodge(): void {
    const move = this.getMoveVector();
    const len = Math.hypot(move.x, move.y);
    if (len > 0.05) {
      this.queueDodge(move.x / len, move.y / len);
    } else {
      this.queueDodge(this.lastNonZeroDir.x, this.lastNonZeroDir.y);
    }
  }

  getJoystickVisual(): JoystickVisualState {
    return {
      active: this.activePointerId !== null,
      originX: this.originX,
      originY: this.originY,
      knobX: this.knobX,
      knobY: this.knobY,
      radius: MAX_RADIUS_PX,
      intensity: this.stickIntensity,
    };
  }

  reset(): void {
    this.pressedKeys.clear();
    this.releaseActivePointer();
    this.pendingDodge = null;
    this.jumpBufferTimer = 0;
    this.stickJumpLatched = false;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.reset();

    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerCancel);
    this.canvas.removeEventListener('lostpointercapture', this.handlePointerCancel);

    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
  }

  private queueDodge(dirX: number, dirY: number): void {
    const len = Math.hypot(dirX, dirY);
    const nx = len > 0.001 ? dirX / len : this.lastNonZeroDir.x;
    const ny = len > 0.001 ? dirY / len : this.lastNonZeroDir.y;
    this.lastNonZeroDir = { x: nx, y: ny };
    this.pendingDodge = { x: nx, y: ny };
    this.callbacks.onDodge?.(nx, ny);
  }

  private queueJump(): void {
    this.jumpBufferTimer = 0.16;
    this.callbacks.onJump?.();
  }

  private toCanvasPoint(e: PointerEvent): Vec2 {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  private updateStickFromPoint(px: number, py: number): void {
    const dx = px - this.originX;
    const dy = py - this.originY;
    const dist = Math.hypot(dx, dy);

    if (dist <= 0.0001) {
      this.knobX = this.originX;
      this.knobY = this.originY;
      this.stickVecX = 0;
      this.stickVecY = 0;
      this.stickIntensity = 0;
      return;
    }

    const clampedDist = Math.min(dist, MAX_RADIUS_PX);
    const nx = dx / dist;
    const ny = dy / dist;
    this.knobX = this.originX + nx * clampedDist;
    this.knobY = this.originY + ny * clampedDist;

    if (dist <= DEADZONE_PX) {
      this.stickVecX = 0;
      this.stickVecY = 0;
      this.stickIntensity = 0;
      return;
    }

    const intensity = Math.min(1, (clampedDist - DEADZONE_PX) / (MAX_RADIUS_PX - DEADZONE_PX));
    this.stickIntensity = intensity;
    this.stickVecX = nx * intensity;
    this.stickVecY = ny * intensity;
    this.lastNonZeroDir = { x: nx, y: ny };

    if (this.stickVecY > 0.56) {
      if (!this.stickJumpLatched) {
        this.stickJumpLatched = true;
        this.queueJump();
      }
    } else if (this.stickVecY < 0.25) {
      this.stickJumpLatched = false;
    }
  }

  private releaseActivePointer(): void {
    if (this.activePointerId !== null) {
      try {
        if (this.canvas.hasPointerCapture(this.activePointerId)) {
          this.canvas.releasePointerCapture(this.activePointerId);
        }
      } catch {
      }
    }
    this.activePointerId = null;
    this.pointerStartTime = 0;
    this.stickVecX = 0;
    this.stickVecY = 0;
    this.stickIntensity = 0;
    this.stickJumpLatched = false;
    this.knobX = this.originX;
    this.knobY = this.originY;
  }

  private readonly handlePointerDown = (e: PointerEvent): void => {
    if (this.activePointerId !== null) return;
    if (e.target !== this.canvas) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const pt = this.toCanvasPoint(e);
    this.activePointerId = e.pointerId;
    this.pointerStartTime = performance.now();
    this.originX = pt.x;
    this.originY = pt.y;
    this.knobX = pt.x;
    this.knobY = pt.y;
    this.stickVecX = 0;
    this.stickVecY = 0;
    this.stickIntensity = 0;

    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
    }
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.activePointerId) return;
    const pt = this.toCanvasPoint(e);
    this.updateStickFromPoint(pt.x, pt.y);
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.activePointerId) return;

    const pt = this.toCanvasPoint(e);
    const dx = pt.x - this.originX;
    const dy = pt.y - this.originY;
    const dist = Math.hypot(dx, dy);
    const elapsedMs = performance.now() - this.pointerStartTime;

    this.releaseActivePointer();

    if (elapsedMs <= FLICK_MAX_MS && dist >= FLICK_MIN_DIST_PX) {
      if (dy > 0 && Math.abs(dy) >= Math.abs(dx) * 1.1) {
        this.queueJump();
      } else {
        this.queueDodge(dx / dist, dy / dist);
      }
    }
  };

  private readonly handlePointerCancel = (e: PointerEvent): void => {
    if (e.pointerId !== this.activePointerId) return;
    this.releaseActivePointer();
  };

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (isEditableElement(e.target)) return;

    if (PREVENT_DEFAULT_KEYS.has(e.code)) {
      e.preventDefault();
    }

    if (MOVE_KEYS.has(e.code)) {
      if ((e.code === 'ArrowDown' || e.code === 'KeyS') && !e.repeat) {
        this.queueJump();
      }
      this.pressedKeys.add(e.code);
      return;
    }

    if (e.repeat) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const keyLower = e.key.toLowerCase();

    if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      this.triggerManualDodge();
      return;
    }

    if (e.code === 'Digit1' || e.code === 'Numpad1' || e.key === '1') {
      this.callbacks.onSelectCard(0);
      return;
    }
    if (e.code === 'Digit2' || e.code === 'Numpad2' || e.key === '2') {
      this.callbacks.onSelectCard(1);
      return;
    }
    if (e.code === 'Digit3' || e.code === 'Numpad3' || e.key === '3') {
      this.callbacks.onSelectCard(2);
      return;
    }

    if (e.code === 'KeyR' || keyLower === 'r') {
      this.callbacks.onReroll();
      return;
    }

    if (e.code === 'KeyE' || e.code === 'KeyQ' || keyLower === 'e' || keyLower === 'q') {
      this.callbacks.onRefugeBurst();
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP' || keyLower === 'p') {
      this.callbacks.onTogglePause();
    }
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    if (MOVE_KEYS.has(e.code)) {
      this.pressedKeys.delete(e.code);
    }
  };

  private readonly handleWindowBlur = (): void => {
    this.pressedKeys.clear();
    this.releaseActivePointer();
  };
}
