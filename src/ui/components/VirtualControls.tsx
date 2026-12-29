import React, { useEffect, useRef, useState } from 'react';
import {
  FIXED_SKILLS,
  getUltimateSkill,
  isFixedSkillUnlocked,
  isUltimateSkillUnlocked,
} from '../../content/skills/skills';
import { GameBridge } from '../gameBridge';
import { PxIcon } from './PxIcon';

interface Props {
  bridge: GameBridge;
}

/**
 * First-Class Mobile Landscape Virtual Dual-Stick Controls (Leather & Brass Compass Style):
 * - Left: Floating analog movement stick
 * - Right: Smart Auto-Aim Attack seal, Dash (3s CD, 0.3s invuln), Fixed Skills, Cooldown Ultimate, Potion, Auto-Fire (default OFF)
 */
export const VirtualControls: React.FC<Props> = ({ bridge }) => {
  const [, setCtrlTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setCtrlTick((t) => t + 1), 85);
    return () => window.clearInterval(timer);
  }, []);

  const { sim, input } = bridge;
  const p = sim.profile;
  const inDungeon = sim.sceneMode === 'dungeon';

  const movePid = useRef<number | null>(null);
  const moveOrigin = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [stickPos, setStickPos] = useState<{ active: boolean; ox: number; oy: number; kx: number; ky: number }>({
    active: false,
    ox: 86,
    oy: 86,
    kx: 0,
    ky: 0,
  });

  const firePid = useRef<number | null>(null);
  const fireOrigin = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [firing, setFiring] = useState(false);

  const MAX_R = 46;

  const onMoveDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePid.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    movePid.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    const ox = e.clientX - rect.left;
    const oy = e.clientY - rect.top;
    moveOrigin.current = { x: e.clientX, y: e.clientY };
    setStickPos({ active: true, ox, oy, kx: 0, ky: 0 });
    input.setVirtualMove(0, 0);
  };

  const onMoveMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePid.current !== e.pointerId) return;
    const dx = e.clientX - moveOrigin.current.x;
    const dy = e.clientY - moveOrigin.current.y;
    const d = Math.hypot(dx, dy);
    const clamped = Math.min(d, MAX_R);
    const nx = d > 1 ? (dx / d) * (clamped / MAX_R) : 0;
    const ny = d > 1 ? (dy / d) * (clamped / MAX_R) : 0;
    setStickPos((prev) => ({ ...prev, kx: nx * MAX_R, ky: ny * MAX_R }));
    input.setVirtualMove(nx, ny);
  };

  const onMoveUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePid.current !== e.pointerId) return;
    movePid.current = null;
    setStickPos((prev) => ({ ...prev, active: false, kx: 0, ky: 0 }));
    input.setVirtualMove(0, 0);
  };

  const onFireDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    firePid.current = e.pointerId;
    fireOrigin.current = { x: e.clientX, y: e.clientY };
    setFiring(true);
    input.setVirtualFire(true, 0, 0, false);
  };

  const onFireMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePid.current !== e.pointerId) return;
    const dx = e.clientX - fireOrigin.current.x;
    const dy = e.clientY - fireOrigin.current.y;
    const d = Math.hypot(dx, dy);
    if (d > 14) {
      input.setVirtualFire(true, dx / d, dy / d, true);
    } else {
      input.setVirtualFire(true, 0, 0, false);
    }
  };

  const onFireUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePid.current !== e.pointerId) return;
    firePid.current = null;
    setFiring(false);
    input.setVirtualFire(false, 0, 0, false);
  };

  const interactLabel = inDungeon ? sim.getNearbyDungeonInteractLabel() : sim.nearbyTownNpc?.name ?? null;
  const dashCd = Math.max(0, sim.player.dashCd);
  const potionCd = Math.max(0, sim.player.potionCd);
  const skill1 = FIXED_SKILLS.starlight_shock;
  const skill1Unlocked = isFixedSkillUnlocked(p, skill1.id);
  const skill1Cd = Math.max(0, sim.player.skillCds[0]);
  const activeUlt = getUltimateSkill(p.activeUltimateId);
  const ultUnlocked = isUltimateSkillUnlocked(p, activeUlt.id);
  const ultCd = Math.max(0, sim.player.ultCd);

  return (
    <div className="vctrl-layer">
      {/* Left Floating Brass-Compass Movement Stick Zone */}
      <div
        className="vctrl-move-zone"
        onPointerDown={onMoveDown}
        onPointerMove={onMoveMove}
        onPointerUp={onMoveUp}
        onPointerCancel={onMoveUp}
      >
        <div
          className={`vctrl-stick-base ${stickPos.active ? 'active' : ''}`}
          style={{ left: stickPos.ox, top: stickPos.oy }}
        >
          <div
            className="vctrl-stick-knob"
            style={{ transform: `translate(${stickPos.kx}px, ${stickPos.ky}px)` }}
          />
        </div>
      </div>

      {/* Right Action Medallion Cluster */}
      <div className="vctrl-right-cluster">
        {interactLabel && (
          <button
            className="vctrl-btn vctrl-interact"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              input.triggerVirtualInteract();
            }}
          >
            <PxIcon bridge={bridge} name="icon_ui_star" size="sm" />
            <span>{interactLabel.slice(0, 6)}</span>
          </button>
        )}

        {inDungeon && (
          <>
            <button
              className={`vctrl-btn vctrl-auto ${input.autoFire ? 'on' : ''}`}
              onPointerDown={(e) => {
                e.stopPropagation();
                input.autoFire = !input.autoFire;
                bridge.notify();
              }}
            >
              {input.autoFire ? '自动:开' : '自动:关'}
            </button>

            <button
              className={`vctrl-btn vctrl-potion ${potionCd > 0 || p.potions <= 0 ? 'cd' : ''}`}
              onPointerDown={(e) => {
                e.stopPropagation();
                input.triggerVirtualPotion();
              }}
            >
              <PxIcon bridge={bridge} name="icon_potion" size="md" />
              <small>{potionCd > 0 ? `${potionCd.toFixed(1)}s` : `×${p.potions}`}</small>
            </button>

            <button
              className={`vctrl-btn vctrl-skill ${!skill1Unlocked ? 'locked cd' : skill1Cd > 0 ? 'cd' : ''}`}
              onPointerDown={(e) => {
                e.stopPropagation();
                input.triggerVirtualSkill(0);
              }}
            >
              <PxIcon bridge={bridge} name={skill1Unlocked ? skill1.iconKey : 'icon_ui_lock'} size="md" />
              <small>{!skill1Unlocked ? '4层首领' : skill1Cd > 0 ? `${skill1Cd.toFixed(1)}s` : '冲击'}</small>
            </button>

            {p.enteredCh2 && (
              <button className={'vctrl-btn vctrl-trap ' + (sim.player.skillCds[1] > 0 ? 'cd' : '')}
                onPointerDown={e => { e.preventDefault(); e.stopPropagation(); input.triggerVirtualSkill(1); }}>
                <PxIcon bridge={bridge} name={FIXED_SKILLS.gravity_trap.iconKey} size="md" />
                <small>{sim.player.skillCds[1] > 0 ? sim.player.skillCds[1].toFixed(1) + 's' : '引力'}</small>
              </button>
            )}

            <button
              className={`vctrl-btn vctrl-ult ${!ultUnlocked ? 'locked cd' : ultCd <= 0 ? 'ready' : 'cd'}`}
              onPointerDown={(e) => {
                e.stopPropagation();
                input.triggerVirtualUlt();
              }}
            >
              <PxIcon bridge={bridge} name={ultUnlocked ? activeUlt.iconKey : 'icon_ui_lock'} size="md" />
              <small>{!ultUnlocked ? '8层首领' : ultCd <= 0 ? '大招!' : `${Math.ceil(ultCd)}s`}</small>
            </button>

            <button
              className={`vctrl-btn vctrl-dash ${dashCd > 0 ? 'cd' : ''}`}
              onPointerDown={(e) => {
                e.stopPropagation();
                input.triggerVirtualDash();
              }}
            >
              <PxIcon bridge={bridge} name="icon_ui_dash" size="md" />
              <small>{dashCd > 0 ? `${dashCd.toFixed(1)}s` : '冲刺'}</small>
            </button>

            <button
              className={`vctrl-btn vctrl-attack ${firing ? 'firing' : ''}`}
              onPointerDown={onFireDown}
              onPointerMove={onFireMove}
              onPointerUp={onFireUp}
              onPointerCancel={onFireUp}
            >
              <PxIcon bridge={bridge} name="icon_ui_sword" size="lg" />
              <small>攻击/拖瞄</small>
            </button>
          </>
        )}
      </div>
    </div>
  );
};
