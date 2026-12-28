import { InputState } from '../sim/core/types';

export interface InputCallbacks {
  onToggleAutoFire: () => void;
  onToggleCharacterModal: () => void;
  onEscapePressed: () => void;
  onUserGesture: () => void;
  onInputModeChange: (isTouch: boolean) => void;
  isModalOpen: () => boolean;
}

/**
 * Dual-Mode Adaptive Input Manager:
 * - Desktop: WASD + Mouse Aim/LMB + Space/RMB Dash + Q Potion + E Interact + F AutoFire + C/B Character Bag
 * - Mobile Landscape: Seamless Virtual Left Stick + Right Attack (Smart Auto-Aim + Drag Aim) + Dash/Potion/Interact
 */
export class InputManager {
  private readonly keys = new Set<string>();
  private dashBufferSec = 0;
  private reloadBufferSec = 0;
  private skillBufferSec = 0;
  private ultBufferSec = 0;
  private interactBufferSec = 0;
  private potionBufferSec = 0;

  mouseScreenX = typeof window !== 'undefined' ? window.innerWidth / 2 : 640;
  mouseScreenY = typeof window !== 'undefined' ? window.innerHeight / 2 : 360;
  mouseDown = false;
  autoFire = false;
  isTouchMode = false;

  // Virtual touch controls state (driven by React VirtualControls component)
  private vMoveX = 0;
  private vMoveY = 0;
  private vFireHeld = false;
  private vAimDirX = 0;
  private vAimDirY = 0;
  private vUseAimDir = false;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly cb: InputCallbacks) {
    // Detect coarse pointer on initial boot so mobile immediately displays touch controls
    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      this.isTouchMode = true;
    }
    this.bind();
  }

  private setTouchMode(flag: boolean): void {
    if (this.isTouchMode !== flag) {
      this.isTouchMode = flag;
      this.cb.onInputModeChange(flag);
    }
  }

  // Virtual touch hooks called by Mobile Landscape UI
  setVirtualMove(x: number, y: number): void {
    this.setTouchMode(true);
    this.cb.onUserGesture();
    this.vMoveX = x;
    this.vMoveY = y;
  }

  setVirtualFire(held: boolean, aimDirX = 0, aimDirY = 0, manualDir = false): void {
    this.setTouchMode(true);
    this.cb.onUserGesture();
    this.vFireHeld = held;
    this.vAimDirX = aimDirX;
    this.vAimDirY = aimDirY;
    this.vUseAimDir = manualDir;
  }

  triggerVirtualDash(): void {
    this.setTouchMode(true);
    this.cb.onUserGesture();
    this.dashBufferSec = 0.16;
  }

  triggerVirtualReload(): void {
    this.setTouchMode(true);
    this.cb.onUserGesture();
    this.reloadBufferSec = 0.16;
  }

  triggerVirtualSkill(): void {
    this.setTouchMode(true);
    this.cb.onUserGesture();
    this.skillBufferSec = 0.16;
  }

  triggerVirtualUlt(): void {
    this.setTouchMode(true);
    this.cb.onUserGesture();
    this.ultBufferSec = 0.18;
  }

  triggerVirtualPotion(): void {
    this.setTouchMode(true);
    this.cb.onUserGesture();
    this.potionBufferSec = 0.16;
  }

  triggerVirtualInteract(): void {
    this.setTouchMode(true);
    this.cb.onUserGesture();
    this.interactBufferSec = 0.18;
  }

  clearBuffers(): void {
    this.dashBufferSec = 0;
    this.reloadBufferSec = 0;
    this.skillBufferSec = 0;
    this.ultBufferSec = 0;
    this.interactBufferSec = 0;
    this.potionBufferSec = 0;
    this.mouseDown = false;
    this.vMoveX = 0;
    this.vMoveY = 0;
    this.vFireHeld = false;
  }

  private bind(): void {
    window.addEventListener('keydown', (e) => {
      // Ignore keyboard shortcuts while typing inside an input/textarea (e.g. Save Import box)
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      this.setTouchMode(false);
      this.cb.onUserGesture();

      if (e.code === 'Escape') {
        if (e.repeat) return;
        e.preventDefault();
        this.cb.onEscapePressed();
        return;
      }
      if (e.code === 'KeyC' || e.code === 'KeyB' || e.code === 'Tab') {
        if (e.repeat) return;
        e.preventDefault();
        this.cb.onToggleCharacterModal();
        return;
      }

      if (this.cb.isModalOpen()) return;
      this.keys.add(e.code);
      if (e.repeat) return;

      if (e.code === 'Space') {
        e.preventDefault();
        this.dashBufferSec = 0.15;
      } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'Digit1') {
        e.preventDefault();
        this.skillBufferSec = 0.16;
      } else if (e.code === 'KeyR') {
        this.reloadBufferSec = 0.16;
      } else if (e.code === 'KeyT' || e.code === 'Digit2') {
        this.ultBufferSec = 0.18;
      } else if (e.code === 'KeyE') {
        this.interactBufferSec = 0.18;
      } else if (e.code === 'KeyQ') {
        this.potionBufferSec = 0.18;
      } else if (e.code === 'KeyF') {
        this.cb.onToggleAutoFire();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseDown = false;
      this.vMoveX = 0;
      this.vMoveY = 0;
      this.vFireHeld = false;
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      this.cb.onUserGesture();
      if (e.pointerType === 'touch') {
        this.setTouchMode(true);
        return;
      }
      this.setTouchMode(false);
      if (this.cb.isModalOpen()) return;
      this.mouseScreenX = e.clientX;
      this.mouseScreenY = e.clientY;
      if (e.button === 0) {
        this.mouseDown = true;
      } else if (e.button === 2) {
        e.preventDefault();
        this.skillBufferSec = 0.16;
      }
    });

    // Prevent right-click drag / auxclick / contextmenu across the whole game window
    window.addEventListener(
      'mousedown',
      (e) => {
        if (e.button === 2) e.preventDefault();
      },
      { passive: false }
    );
    window.addEventListener('auxclick', (e) => {
      if (e.button === 1 || e.button === 2) e.preventDefault();
    });
    window.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.mouseScreenX = e.clientX;
      this.mouseScreenY = e.clientY;
    });

    window.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'mouse' && e.button === 0) this.mouseDown = false;
    });
  }

  sample(dt: number, aimWorldX: number, aimWorldY: number): InputState {
    if (this.cb.isModalOpen()) {
      this.clearBuffers();
      return {
        moveX: 0,
        moveY: 0,
        aimWorldX,
        aimWorldY,
        aimDirX: 0,
        aimDirY: 0,
        useAimDir: false,
        smartAutoAim: this.isTouchMode,
        fireHeld: false,
        autoFire: false,
        dashPressed: false,
        reloadPressed: false,
        skillPressed: false,
        ultPressed: false,
        interactPressed: false,
        potionPressed: false,
      };
    }

    let moveX = this.vMoveX;
    let moveY = this.vMoveY;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveY -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveY += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;

    const dashPressed = this.dashBufferSec > 0;
    const reloadPressed = this.reloadBufferSec > 0;
    const skillPressed = this.skillBufferSec > 0;
    const ultPressed = this.ultBufferSec > 0;
    const interactPressed = this.interactBufferSec > 0;
    const potionPressed = this.potionBufferSec > 0;
    this.dashBufferSec = Math.max(0, this.dashBufferSec - dt);
    this.reloadBufferSec = 0;
    this.skillBufferSec = 0;
    this.ultBufferSec = 0;
    // One-shot consume on interact so buffered E / touch tap can never fire twice
    this.interactBufferSec = 0;
    this.potionBufferSec = Math.max(0, this.potionBufferSec - dt);

    return {
      moveX,
      moveY,
      aimWorldX,
      aimWorldY,
      aimDirX: this.vAimDirX,
      aimDirY: this.vAimDirY,
      useAimDir: this.vUseAimDir,
      smartAutoAim: this.isTouchMode,
      fireHeld: this.mouseDown || this.vFireHeld,
      autoFire: this.autoFire,
      dashPressed,
      reloadPressed,
      skillPressed,
      ultPressed,
      interactPressed,
      potionPressed,
    };
  }
}
