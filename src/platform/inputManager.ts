import { InputState } from '../sim/core/types';

export interface InputCallbacks {
  onToggleAutoFire: () => void;
  onToggleCharacterModal: () => void;
  onEscapePressed: () => void;
  onUserGesture: () => void;
  onInputModeChange: (isTouch: boolean) => void;
  isModalOpen: () => boolean;
  isDungeonPlaying: () => boolean;
}

/**
 * Dual-Mode Adaptive Input Manager:
 * - Desktop: WASD + Mouse Aim/LMB + Space Dash + 1/Shift/RMB Skill1 + 2 Skill2 + 3 Skill3 + T/4 Ult + Q Potion + E Interact + F AutoFire (default OFF) + C/B Character
 * - Mobile Landscape: Floating Left Stick + Right Attack + Dash/Skills/Ult/Potion/Interact
 */
export class InputManager {
  private readonly keys = new Set<string>();
  private dashBufferSec = 0;
  private skill1BufferSec = 0;
  private skill2BufferSec = 0;
  private skill3BufferSec = 0;
  private ultBufferSec = 0;
  private interactBufferSec = 0;
  private potionBufferSec = 0;

  mouseScreenX = typeof window !== 'undefined' ? window.innerWidth / 2 : 640;
  mouseScreenY = typeof window !== 'undefined' ? window.innerHeight / 2 : 360;
  mouseDown = false;
  private rightPointer: number | null = null;
  private aimMarker?: HTMLElement;
  readonly isDesktopEdge = /\bEdg\//.test(navigator.userAgent);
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

  triggerVirtualSkill(slotIdx: 0 | 1 | 2 = 0): void {
    this.cb.onUserGesture();
    if (slotIdx === 0) this.skill1BufferSec = 0.16;
    else if (slotIdx === 1) this.skill2BufferSec = 0.16;
    else this.skill3BufferSec = 0.16;
  }

  triggerVirtualUlt(): void {
    this.cb.onUserGesture();
    this.ultBufferSec = 0.18;
  }

  triggerVirtualPotion(): void {
    this.cb.onUserGesture();
    this.potionBufferSec = 0.16;
  }

  triggerVirtualInteract(): void {
    this.cb.onUserGesture();
    this.interactBufferSec = 0.18;
  }

  private inCombat(): boolean {
    return this.cb.isDungeonPlaying() && !this.cb.isModalOpen();
  }

  private endRightDrag(): void {
    const id = this.rightPointer;
    this.rightPointer = null;
    if (id !== null && this.canvas.hasPointerCapture(id)) this.canvas.releasePointerCapture(id);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.aimMarker?.remove();
    this.aimMarker = undefined;
  }

  private beginRightDrag(e: PointerEvent): void {
    if (this.rightPointer !== null) return;
    this.rightPointer = e.pointerId;
    this.skill1BufferSec = 0.16;
    const capture = () => {
      if (this.rightPointer !== e.pointerId || !this.inCombat()) return;
      // The pointer can already have left the page when a lock request is rejected.
      try { this.canvas.setPointerCapture(e.pointerId); } catch { /* inactive pointer */ }
    };
    if (!this.isDesktopEdge || !this.canvas.requestPointerLock) {
      capture();
      return;
    }
    // Keep the physical cursor still during an Edge right-drag. The page cannot
    // change Edge's own per-site gesture rules. Do not lock on ordinary attacks.
    try {
      void this.canvas.requestPointerLock()?.catch(capture);
    } catch {
      capture();
    }
  }

  private updateAim(e: PointerEvent): void {
    if (document.pointerLockElement === this.canvas) {
      this.mouseScreenX = Math.max(0, Math.min(window.innerWidth, this.mouseScreenX + e.movementX));
      this.mouseScreenY = Math.max(0, Math.min(window.innerHeight, this.mouseScreenY + e.movementY));
      if (this.aimMarker) {
        this.aimMarker.style.left = this.mouseScreenX + 'px';
        this.aimMarker.style.top = this.mouseScreenY + 'px';
      }
    } else {
      this.mouseScreenX = e.clientX;
      this.mouseScreenY = e.clientY;
    }
  }

  clearBuffers(): void {
    this.endRightDrag();
    this.dashBufferSec = 0;
    this.skill1BufferSec = 0;
    this.skill2BufferSec = 0;
    this.skill3BufferSec = 0;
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
        this.skill1BufferSec = 0.16;
      } else if (e.code === 'Digit2') {
        e.preventDefault();
        this.skill2BufferSec = 0.16;
      } else if (e.code === 'Digit3') {
        e.preventDefault();
        this.skill3BufferSec = 0.16;
      } else if (e.code === 'KeyT' || e.code === 'Digit4') {
        e.preventDefault();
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
      this.clearBuffers();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.keys.clear();
        this.clearBuffers();
      }
    });

    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement !== this.canvas) {
        this.aimMarker?.remove();
        this.aimMarker = undefined;
        return;
      }
      // A quick tap, Esc, settlement or a modal can beat an asynchronous grant.
      if (this.rightPointer === null || !this.inCombat()) {
        this.endRightDrag();
        return;
      }
      const marker = document.createElement('span');
      marker.className = 'combat-mouse-aim';
      marker.setAttribute('aria-hidden', 'true');
      marker.style.left = this.mouseScreenX + 'px';
      marker.style.top = this.mouseScreenY + 'px';
      this.aimMarker = marker;
      document.body.append(marker);
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      this.cb.onUserGesture();
      if (e.pointerType === 'touch') {
        this.setTouchMode(true);
        return;
      }
      this.setTouchMode(false);
      if (this.cb.isModalOpen()) return;
      this.updateAim(e);
      if (e.button === 0) this.mouseDown = true;
      if (e.button === 2 && this.inCombat()) {
        e.preventDefault();
        this.beginRightDrag(e);
      }
    });

    // With two buttons held, pressing/releasing the second button produces
    // pointermove, not another pointerdown/up. Keep attack and skill independent.
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.updateAim(e);
      if (!(e.buttons & 1)) this.mouseDown = false;
      if (!(e.buttons & 2) && this.rightPointer === e.pointerId) this.endRightDrag();
      if (!this.inCombat()) return;
      if (e.button === 2 && (e.buttons & 2) && e.target === this.canvas) this.beginRightDrag(e);
      if (e.button === 0 && (e.buttons & 1) && this.rightPointer === e.pointerId) this.mouseDown = true;
      if (this.rightPointer === e.pointerId) e.preventDefault();
    }, { capture: true, passive: false });

    const finishPointer = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      this.mouseDown = false;
      if (this.rightPointer === e.pointerId) this.endRightDrag();
    };
    window.addEventListener('pointerup', finishPointer, true);
    window.addEventListener('pointercancel', finishPointer, true);

    const preventCombatGesture = (e: MouseEvent) => {
      if (!this.inCombat()) return;
      if (e.type === 'contextmenu' || e.type === 'dragstart' ||
          e.button === 1 || e.button === 2 || (e.buttons & 2)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    for (const name of ['mousedown', 'mousemove', 'mouseup', 'auxclick', 'contextmenu', 'dragstart'] as const) {
      window.addEventListener(name, preventCombatGesture, { capture: true, passive: false });
    }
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
        skill1Pressed: false,
        skill2Pressed: false,
        skill3Pressed: false,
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
    const skill1Pressed = this.skill1BufferSec > 0;
    const skill2Pressed = this.skill2BufferSec > 0;
    const skill3Pressed = this.skill3BufferSec > 0;
    const ultPressed = this.ultBufferSec > 0;
    const interactPressed = this.interactBufferSec > 0;
    const potionPressed = this.potionBufferSec > 0;
    this.dashBufferSec = Math.max(0, this.dashBufferSec - dt);
    this.skill1BufferSec = 0;
    this.skill2BufferSec = 0;
    this.skill3BufferSec = 0;
    this.ultBufferSec = 0;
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
      skill1Pressed,
      skill2Pressed,
      skill3Pressed,
      ultPressed,
      interactPressed,
      potionPressed,
    };
  }
}
