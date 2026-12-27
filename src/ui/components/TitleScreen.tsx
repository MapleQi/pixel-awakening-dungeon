import React from 'react';
import { GameBridge } from '../gameBridge';
import { PxIcon } from './PxIcon';

interface Props {
  bridge: GameBridge;
}

const SHOWCASE_WEAPONS = [
  { key: 'icon_wpn_pen', label: '钢笔剑' },
  { key: 'icon_wpn_cube', label: '魔方枪' },
  { key: 'icon_wpn_cannon', label: '爆裂炮' },
  { key: 'icon_wpn_staff', label: '星辉杖' },
];

export const TitleScreen: React.FC<Props> = ({ bridge }) => {
  const { sim, renderer, audio } = bridge;
  const p = sim.profile;
  const hasProgress = p.level > 1 || p.stats.totalKills > 0 || p.completedQuests.length > 0;

  const onBackdropClick = (e: React.PointerEvent<HTMLDivElement>) => {
    renderer.spawnTitleBurst(e.clientX, e.clientY);
    audio.play('pickup');
  };

  return (
    <div className="title-overlay" onPointerDown={onBackdropClick}>
      <div className="title-stage" onPointerDown={(e) => e.stopPropagation()}>
        {/* Left: Engraved Brass Astrolabe Medallion Pedestal */}
        <div
          className="title-pedestal"
          onPointerDown={(e) => {
            renderer.spawnTitleBurst(e.clientX, e.clientY);
            audio.play('pickup');
          }}
          title="点击触发黄铜星盘金芒"
        >
          <div className="pedestal-ring ring-outer" />
          <div className="pedestal-ring ring-inner" />
          <div className="pedestal-plinth" />

          <img src={renderer.assets.getIconUrl('student')} alt="星辉见习生" className="pedestal-hero" />
          <img src={renderer.assets.getIconUrl('pet_cat')} alt="流浪橘座校猫" className="pedestal-cat" />

          <div className="pedestal-weapons">
            {SHOWCASE_WEAPONS.map((w, idx) => (
              <div
                key={w.key}
                className={`orbit-wpn orbit-${idx}`}
                style={{ animationDelay: `${idx * 0.45}s` }}
                title={w.label}
              >
                <img src={renderer.assets.getIconUrl(w.key)} alt={w.label} className="item-px-icon" />
              </div>
            ))}
          </div>
        </div>

        {/* Right: Walnut-Bound Aged Parchment Academy Proclamation */}
        <div className="title-card">
          <span className="title-rivet tl" />
          <span className="title-rivet tr" />
          <span className="title-rivet bl" />
          <span className="title-rivet br" />

          <div className="title-crest-bar">
            <PxIcon bridge={bridge} name="icon_ui_crest" size="crest" alt="星辉魔导学院纹章" />
            <div className="title-act-ribbon">
              <PxIcon bridge={bridge} name="icon_ui_star" size="xs" />
              <span>第一幕 · 星辉魔导学院 ⟶ 第二幕 · 第 99 号异象大厦</span>
            </div>
          </div>

          <div className="logo-wrap">
            <h1 className="game-logo">星辉异象录</h1>
            <PxIcon bridge={bridge} name="icon_ui_wax_seal" size="lg" />
          </div>
          <div className="logo-en">STARLIGHT ANOMALY CHRONICLES · 3D VOXEL ARPG</div>

          <p className="title-desc">
            3D 方块体素地牢动作与硬核长线养成：原生支持导入你的 Minecraft 皮肤与贴身外穿 3D 护甲！探索星辉学院主城、挑战 5 层试炼塔，巧用主动战技与终极奥义击破首领韧性，毕业后直探无尽星渊与第 99 号异象大厦。
          </p>

          <div className="title-feature-strip">
            <span style={{ animationDelay: '0.06s' }}>
              <PxIcon bridge={bridge} name="icon_ui_crest" size="xs" /> 3D体素 · 原生MC换肤
            </span>
            <span style={{ animationDelay: '0.14s' }}>
              <PxIcon bridge={bridge} name="icon_ui_sword" size="xs" /> 贴身护甲 · 3D雕刻神兵
            </span>
            <span style={{ animationDelay: '0.22s' }}>
              <PxIcon bridge={bridge} name="icon_ui_anvil" size="xs" /> 锻造洗练 · 3核博弈
            </span>
            <span style={{ animationDelay: '0.30s' }}>
              <PxIcon bridge={bridge} name="icon_ui_crown" size="xs" /> 硬核成长 · 无尽星渊
            </span>
          </div>

          <div className="title-actions">
            <button
              className="act-btn primary big-start sheen-btn"
              onClick={(e) => {
                renderer.spawnTitleBurst(e.clientX, e.clientY);
                bridge.enterAcademyTown();
              }}
            >
              <span className="btn-sheen" />
              <PxIcon bridge={bridge} name="icon_ui_wax_seal" size="md" />
              {hasProgress ? (
                <span>
                  继续冒险 · <b className="num-font">Lv.{p.level}</b>（战力{' '}
                  <b className="num-font">{sim.build.combatPower}</b>）
                </span>
              ) : (
                <span>启封入学 · 踏入星辉魔导学院</span>
              )}
            </button>
            <button className="act-btn" onClick={() => bridge.toggleFullscreen()}>
              <PxIcon bridge={bridge} name="icon_ui_fullscreen" size="sm" /> 全屏横屏
            </button>
            <button className="act-btn" onClick={() => bridge.openModal('save_settings')}>
              <PxIcon bridge={bridge} name="icon_ui_save" size="sm" /> 卷宗存档
            </button>
          </div>

          <div className="title-ctrl-hint">
            PC：WASD 移动 · 左键/F 普攻 · 右键/1 战技 · R 奥义 · Space 翻滚 · Q 喝药 · E 交互 · C 行囊 ｜ 手机横屏双摇杆
          </div>
        </div>
      </div>
    </div>
  );
};
