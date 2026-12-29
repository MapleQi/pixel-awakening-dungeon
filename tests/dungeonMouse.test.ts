import { afterEach, describe, expect, it, vi } from 'vitest';
import { InputManager } from '../src/platform/inputManager';

// Use an isolated event target so the same listener sees both the canvas and
// window half of a chord without a browser dependency in the simulation suite.
function setup(edge = true) {
  const state = { playing: true, modal: false };
  const canvas = Object.assign(new EventTarget(), {
    innerWidth: 960, innerHeight: 540,
    requestPointerLock: vi.fn(async () => {}),
    setPointerCapture: vi.fn(), hasPointerCapture: vi.fn(() => false), releasePointerCapture: vi.fn(),
  });
  const doc = Object.assign(new EventTarget(), {
    pointerLockElement: null as typeof canvas | null,
    createElement: () => ({ style: {}, setAttribute: vi.fn(), remove: vi.fn() }),
    body: { append: vi.fn() },
    exitPointerLock: vi.fn(() => { doc.pointerLockElement = null; }),
  });
  vi.stubGlobal('navigator', { userAgent: edge ? 'Chrome/159 Edg/159' : 'Chrome/159' });
  vi.stubGlobal('window', canvas);
  vi.stubGlobal('document', doc);
  const input = new InputManager(canvas as unknown as HTMLCanvasElement, {
    onToggleAutoFire: vi.fn(), onToggleCharacterModal: vi.fn(), onEscapePressed: vi.fn(),
    onUserGesture: vi.fn(), onInputModeChange: vi.fn(),
    isModalOpen: () => state.modal, isDungeonPlaying: () => state.playing,
  });
  const fire = (type: string, button: number, buttons: number, props = {}) => {
    const event = Object.assign(new Event(type, { cancelable: true }), {
      pointerId: 11, pointerType: 'mouse', clientX: 300, clientY: 200,
      movementX: 0, movementY: 0, button, buttons, ...props,
    });
    canvas.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const lock = () => {
    doc.pointerLockElement = canvas;
    doc.dispatchEvent(new Event('pointerlockchange'));
  };
  const sample = () => input.sample(1/60, 0, 0);
  return { input, state, canvas, doc, fire, lock, sample };
}

afterEach(() => vi.unstubAllGlobals());

describe('Dungeon mouse gestures', () => {
  it('locks only for combat right-drag and tracks aim from relative movement', () => {
    const { canvas, doc, fire, lock, input, sample } = setup();
    expect(fire('pointerdown',2,2)).toBe(true);
    expect(canvas.requestPointerLock).toHaveBeenCalledOnce();
    lock();
    fire('pointermove',-1,2,{movementX:50,movementY:-21});
    expect([input.mouseScreenX,input.mouseScreenY]).toEqual([350,179]);
    expect(fire('contextmenu',2,0)).toBe(true);
    expect(fire('dragstart',0,2)).toBe(true);
    expect(sample().skill1Pressed).toBe(true);
    expect(sample().skill1Pressed).toBe(false);
    fire('pointerup',2,0);
    expect(doc.exitPointerLock).toHaveBeenCalledOnce();
  });

  it('handles both orders of mouse button chords without sticking attack or repeating shock', () => {
    const { fire, sample, lock, doc } = setup();
    fire('pointerdown',0,1);
    fire('pointermove',2,3);
    lock();
    expect(sample()).toMatchObject({ fireHeld:true, skill1Pressed:true });
    fire('pointermove',-1,3);
    fire('pointermove',2,1);
    expect(doc.pointerLockElement).toBeNull();
    expect(sample()).toMatchObject({ fireHeld:true, skill1Pressed:false });
    fire('pointerup',0,0);
    fire('pointerdown',2,2);
    fire('pointermove',0,3);
    expect(sample()).toMatchObject({ fireHeld:true, skill1Pressed:true });
    fire('pointermove',0,2);
    expect(sample().fireHeld).toBe(false);
    fire('pointerup',2,0);
    expect(sample().fireHeld).toBe(false);
  });

  it('releases on a late grant, pointer cancel, blur or a paused game', () => {
    const { fire, lock, doc, input, state } = setup();
    fire('pointerdown',2,2);
    fire('pointerup',2,0);
    lock();
    expect(doc.body.append).not.toHaveBeenCalled();
    for (const reason of ['pointercancel','blur','pause']) {
      fire('pointerdown',2,2);
      lock();
      if (reason==='pause') { state.modal=true; input.clearBuffers(); }
      else fire(reason,-1,0);
      expect(doc.pointerLockElement).toBeNull();
    }
  });

  it('leaves menus, touch and town alone, and falls back when Edge rejects the lock', async () => {
    const { canvas, fire, state, sample } = setup();
    state.playing=false;
    expect(fire('pointerdown',2,2)).toBe(false);
    expect(fire('contextmenu',2,0)).toBe(false);
    state.playing=true;
    state.modal=true;
    expect(fire('mousedown',2,2)).toBe(false);
    expect(fire('pointerdown',2,2)).toBe(false);
    state.modal=false;
    fire('pointerdown',0,1,{pointerType:'touch'});
    expect(canvas.requestPointerLock).not.toHaveBeenCalled();
    expect(sample().skill1Pressed).toBe(false);
    canvas.requestPointerLock.mockRejectedValueOnce(new Error('not allowed'));
    fire('pointerdown',2,2);
    await Promise.resolve();
    expect(canvas.setPointerCapture).toHaveBeenCalledWith(11);
    expect(sample().skill1Pressed).toBe(true);
  });

  it('keeps normal absolute mouse aim outside desktop Edge', () => {
    const { canvas, input, fire } = setup(false);
    fire('pointerdown',2,2);
    expect(canvas.requestPointerLock).not.toHaveBeenCalled();
    expect(canvas.setPointerCapture).toHaveBeenCalledWith(11);
    fire('pointermove',-1,2,{clientX:88,clientY:66});
    expect([input.mouseScreenX,input.mouseScreenY]).toEqual([88,66]);
  });
});
