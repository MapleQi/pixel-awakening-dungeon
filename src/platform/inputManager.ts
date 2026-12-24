import { InputState } from '../sim/core/types';

export interface InputCallbacks {
  onToggleAutoFire: () => void;
  onTogglePause: () => void;
  onDraftPick: (idx: number) => void;
  onDraftReroll: () => void;
  onToggleDebug: () => void;
  onUserGesture: () => void;
  getState: () => string;
}

/**
 * Unified Input Abstraction (Keyboard + Mouse + Gamepad + Input Buffering).
 */
export class InputManager {
  private readonly keys = new Set<string>();
  private dashBufferSec = 0;
  private interactBufferSec = 0;
  mouseScreenX = window.innerWidth / 2;
  mouseScreenY = window.innerHeight / 2;
  mouseDown = false;
  autoFire = false;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly cb: InputCallbacks) {
    this.bind();
  }

  private bind(): void {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      this.cb.onUserGesture();

      if (e.code === 'F3') {
        e.preventDefault();
        this.cb.onToggleDebug();
        return;
      }

      const st = this.cb.getState();
      if (st === 'draft') {
        if (e.code === 'Digit1' || e.key === '1') this.cb.onDraftPick(0);
        else if (e.code === 'Digit2' || e.key === '2') this.cb.onDraftPick(1);
        else if (e.code === 'Digit3' || e.key === '3') this.cb.onDraftPick(2);
        else if (e.code === 'KeyR' || e.key.toLowerCase() === 'r') this.cb.onDraftReroll();
        return;
      }

      if (e.code === 'Escape' || e.code === 'Tab') {
        if (st === 'playing' || st === 'paused') {
          e.preventDefault();
          this.cb.onTogglePause();
        }
        return;
      }

      if (st !== 'playing') return;

      if (e.code === 'Space' || e.code === 'ShiftLeft') {
        e.preventDefault();
        this.dashBufferSec = 0.14;
      } else if (e.code === 'KeyE' || e.key.toLowerCase() === 'e') {
        this.interactBufferSec = 0.16;
      } else if (e.code === 'KeyF' || e.key.toLowerCase() === 'f') {
        this.cb.onToggleAutoFire();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseDown = false;
    });

    this.canvas.addEventListener('mousemove', (e) => {
      this.mouseScreenX = e.clientX;
      this.mouseScreenY = e.clientY;
    });

    this.canvas.addEventListener('mousedown', (e) => {
      this.cb.onUserGesture();
      this.mouseScreenX = e.clientX;
      this.mouseScreenY = e.clientY;
      if (e.button === 0) this.mouseDown = true;
      else if (e.button === 2 && this.cb.getState() === 'playing') this.dashBufferSec = 0.14;
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDown = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  sample(dt: number, aimWorldX: number, aimWorldY: number): InputState {
    let moveX = 0;
    let moveY = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveY -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveY += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;

    // Optional Gamepad left stick + right trigger/A-button support
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads[0];
    let padFire = false;
    if (pad) {
      if (Math.abs(pad.axes[0]) > 0.2) moveX = pad.axes[0];
      if (Math.abs(pad.axes[1]) > 0.2) moveY = pad.axes[1];
      if (pad.buttons[0]?.pressed || pad.buttons[5]?.pressed) this.dashBufferSec = 0.12;
      if (pad.buttons[2]?.pressed) this.interactBufferSec = 0.12;
      if (pad.buttons[7]?.pressed) padFire = true;
    }

    const dashPressed = this.dashBufferSec > 0;
    const interactPressed = this.interactBufferSec > 0;
    this.dashBufferSec = Math.max(0, this.dashBufferSec - dt);
    this.interactBufferSec = Math.max(0, this.interactBufferSec - dt);

    return {
      moveX,
      moveY,
      aimWorldX,
      aimWorldY,
      fireHeld: this.mouseDown || padFire,
      autoFire: this.autoFire,
      dashPressed,
      interactPressed,
    };
  }
}
