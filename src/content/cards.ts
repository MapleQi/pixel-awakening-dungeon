import { SeededRNG } from '../sim/core/rng';
import { BuildTag, CardTier, EffectContext } from '../sim/core/types';
import { TriggerBus } from '../sim/rules/triggerBus';
import { StatPipeline } from '../sim/stats/statPipeline';

/**
 * Narrow, clean API that declarative Card & Awakening plugins interact with.
 * Adding 100+ new cards never requires modifying core combat engine plumbing!
 */
export interface CardHost {
  readonly stats: StatPipeline;
  readonly bus: TriggerBus;
  getPlayerPos(): { x: number; y: number; aimAngle: number; hp: number; maxHp: number; shield: number };
  getPlayerDamage(): number;
  getStackCount(cardId: string): number;
  hasAwakening(id: string): boolean;

  // Declarative combat primitives
  addBonusProjectiles(delta: number): void;
  addRicochet(delta: number): void;
  addOrbs(delta: number, doubleFlag?: boolean, speedDelta?: number, critFlag?: boolean): void;
  enableGatling(): void;
  enableOverhealShield(): void;
  enableLowHpRage(): void;
  enableClone(): void;
  setRollBurst(extraShots: number, durationSec: number): void;
  reduceDashCd(sec: number): void;
  healPlayer(amount: number, showText?: boolean): void;
  grantShield(amount: number): void;

  // Triggered combat effects (all carry EffectContext for recursion safety!)
  fireRocket(angle: number, dmg: number, blastRadius: number, ctx: EffectContext): void;
  fireTripleLasers(count: number, dmg: number, ctx: EffectContext): void;
  fireThornNova(count: number, dmg: number, ctx: EffectContext): void;
  triggerChainLightning(originEnemyId: number, dmg: number, jumps: number, ctx: EffectContext): void;
  triggerSkyThunder(count: number, dmg: number, ctx: EffectContext): void;
  triggerExplosion(x: number, y: number, radius: number, dmg: number, color: number, stun: boolean, ctx: EffectContext): void;
  spawnVortex(x: number, y: number, radius: number, duration: number, tickDmg: number, ctx: EffectContext): void;
  pulseDrainAura(radius: number, dmg: number, healRatio: number, ctx: EffectContext): void;
  executeLowHpEnemy(enemyId: number, thresholdPct: number): void;
  setDrainAuraVisual(radius: number): void;
}

export interface CardDef {
  id: string;
  name: string;
  emoji: string;
  tier: CardTier;
  starter?: boolean;
  tags: BuildTag[];
  stackable: boolean;
  desc: string;
  attach(host: CardHost, stacks: number): void;
}

export interface AwakeningDef {
  id: string;
  tag: BuildTag;
  need: number;
  name: string;
  icon: string;
  desc: string;
  attach(host: CardHost): void;
}

export const TAG_META: Record<BuildTag, { label: string; color: string }> = {
  rapid: { label: '🔫 机关枪', color: '#ffbd38' },
  vamp: { label: '🔮 魂球吸血', color: '#c06bff' },
  tank: { label: '🛡️ 血牛反伤', color: '#ff7043' },
  storm: { label: '⚡ 雷电死光', color: '#48f5ff' },
};

export const AWAKENINGS: AwakeningDef[] = [
  {
    id: 'awaken_rapid',
    tag: 'rapid',
    need: 3,
    name: '永动机关枪',
    icon: '🔫',
    desc: '每 4 枪自动射出一枚高爆穿甲火箭，暴击 +18%，武器进化为黄金加特林！',
    attach(host) {
      host.stats.addModifier({ id: 'aw_rapid_cc', sourceId: 'awaken_rapid', stat: 'critChance', kind: 'flat', value: 0.18 });
      host.bus.register({
        id: 'aw_rapid_rocket',
        sourceId: 'awaken_rapid',
        event: 'OnAttack',
        handler: ({ aimAngle, attackIndex, ctx }) => {
          if (attackIndex % 4 === 0) {
            host.fireRocket(aimAngle, host.getPlayerDamage() * 2.1, 95, ctx);
          }
        },
      });
    },
  },
  {
    id: 'awaken_vamp',
    tag: 'vamp',
    need: 3,
    name: '东皇血魔',
    icon: '🔮',
    desc: '魂球额外 +2 颗且连结紫金切割激光环，全能吸血 +18%，贴脸吸干全场！',
    attach(host) {
      host.stats.addModifier({ id: 'aw_vamp_ls', sourceId: 'awaken_vamp', stat: 'lifesteal', kind: 'flat', value: 0.18 });
      host.addOrbs(2, false, 0.25, true);
    },
  },
  {
    id: 'awaken_tank',
    tag: 'tank',
    need: 3,
    name: '不灭血牛',
    icon: '🛡️',
    desc: '每秒自动生成 4% 最大生命护盾，受击立刻震出金色泰坦反击冲击波！',
    attach(host) {
      host.stats.addModifier({ id: 'aw_tank_scale', sourceId: 'awaken_tank', stat: 'scale', kind: 'pct', value: 0.12 });
      let timer = 1.0;
      host.bus.register({
        id: 'aw_tank_shield',
        sourceId: 'awaken_tank',
        event: 'OnTick',
        handler: ({ dt }) => {
          timer -= dt;
          if (timer <= 0) {
            timer = 1.0;
            host.grantShield(host.getPlayerPos().maxHp * 0.04);
          }
        },
      });
      host.bus.register({
        id: 'aw_tank_counter',
        sourceId: 'awaken_tank',
        event: 'OnDamaged',
        icdSec: 0.4,
        handler: ({ ctx }) => {
          const pos = host.getPlayerPos();
          host.triggerExplosion(pos.x, pos.y, 200, host.getPlayerDamage() * 1.4 + pos.maxHp * 0.35, 0xffbe33, true, ctx);
        },
      });
    },
  },
  {
    id: 'awaken_storm',
    tag: 'storm',
    need: 3,
    name: '雷霆法神',
    icon: '⚡',
    desc: '所有闪电与激光伤害 +50%，对 25% 血量以下普通怪直接雷霆处决秒杀！',
    attach(host) {
      host.bus.register({
        id: 'aw_storm_exec',
        sourceId: 'awaken_storm',
        event: 'OnHit',
        handler: ({ enemyId }) => {
          host.executeLowHpEnemy(enemyId, 0.25);
        },
      });
    },
  },
];

export const CARDS: CardDef[] = [
  // ===== 1. 机关枪流 =====
  {
    id: 'roll_reload',
    name: '翻滚连射',
    emoji: '🔫',
    tier: 'gold',
    starter: true,
    tags: ['rapid'],
    stackable: true,
    desc: '每次<strong>翻滚 (Space)</strong> 后 2.8 秒内，普攻额外 <strong>+2 发扇形连射</strong>且攻速 +35%！',
    attach(host, stacks) {
      host.setRollBurst(2 * stacks, 2.8);
    },
  },
  {
    id: 'crit_reset',
    name: '暴击无限滚',
    emoji: '⏱️',
    tier: 'gold',
    tags: ['rapid'],
    stackable: true,
    desc: '暴击率 <strong>+14%</strong>；每次暴击缩减<strong>翻滚 CD 0.65 秒</strong>！',
    attach(host, stacks) {
      host.stats.addModifier({ id: 'card_crit_reset_cc', sourceId: 'crit_reset', stat: 'critChance', kind: 'flat', value: 0.14 * stacks });
      host.bus.register({
        id: 'card_crit_reset_hook',
        sourceId: 'crit_reset',
        event: 'OnCrit',
        icdSec: 0.05,
        handler: () => host.reduceDashCd(0.65 * stacks),
      });
    },
  },
  {
    id: 'split_ricochet',
    name: '分裂弹射',
    emoji: '💥',
    tier: 'silver',
    starter: true,
    tags: ['rapid'],
    stackable: true,
    desc: '普攻额外发射 <strong>+2 道弹道</strong>，且子弹命中后向附近敌人<strong>自动弹射 +2 次</strong>！',
    attach(host, stacks) {
      host.addBonusProjectiles(2 * stacks);
      host.addRicochet(2 * stacks);
    },
  },
  {
    id: 'gatling_overdrive',
    name: '黄金加特林',
    emoji: '🔥',
    tier: 'prismatic',
    starter: true,
    tags: ['rapid'],
    stackable: false,
    desc: '<strong>打破攻速上限！</strong>武器进化为黄金加特林，持续开火攻速狂飙至 <strong>+210%</strong>！',
    attach(host) {
      host.stats.setUncapped('attackSpeed', true);
      host.enableGatling();
    },
  },

  // ===== 2. 魂球吸血流 =====
  {
    id: 'summon_orbs',
    name: '噬魂法球',
    emoji: '🔮',
    tier: 'gold',
    starter: true,
    tags: ['vamp'],
    stackable: true,
    desc: '召唤 <strong>+3 颗高速环绕噬魂球</strong>自动撞击敌人，并附带 <strong>12% 全能吸血</strong>！',
    attach(host, stacks) {
      host.addOrbs(3 * stacks, false, 0, false);
      host.stats.addModifier({ id: 'card_orbs_ls', sourceId: 'summon_orbs', stat: 'lifesteal', kind: 'flat', value: 0.12 * stacks });
    },
  },
  {
    id: 'soul_leech',
    name: '嗜魂虹吸',
    emoji: '🩸',
    tier: 'silver',
    tags: ['vamp'],
    stackable: true,
    desc: '全能吸血 <strong>+20%</strong>，脚下展开暗红吸魂环，持续灼烧贴身敌人并回血！',
    attach(host, stacks) {
      host.stats.addModifier({ id: 'card_leech_ls', sourceId: 'soul_leech', stat: 'lifesteal', kind: 'flat', value: 0.2 * stacks });
      const radius = 140 + (stacks - 1) * 24;
      host.setDrainAuraVisual(radius);
      let tick = 0.28;
      host.bus.register({
        id: 'card_leech_aura',
        sourceId: 'soul_leech',
        event: 'OnTick',
        handler: ({ dt, ctx }) => {
          tick -= dt;
          if (tick <= 0) {
            tick = 0.28;
            host.pulseDrainAura(radius, (12 + host.getPlayerDamage() * 0.42) * stacks, 0.55, ctx);
          }
        },
      });
    },
  },
  {
    id: 'hyper_orbs',
    name: '六球超频',
    emoji: '🪐',
    tier: 'gold',
    tags: ['vamp'],
    stackable: false,
    desc: '若无魂球先赠 3 颗；魂球数量<strong>翻倍（上限 10 颗）</strong>、转速 +100% 且可暴击！',
    attach(host) {
      host.addOrbs(0, true, 1.0, true);
    },
  },
  {
    id: 'blood_shield_loop',
    name: '血盾永动机',
    emoji: '🌋',
    tier: 'prismatic',
    tags: ['vamp'],
    stackable: false,
    desc: '溢出治疗 <strong>100% 转为护盾</strong>；累计回复/获盾满 90 点自动爆发<strong>猩红血爆</strong>！',
    attach(host) {
      host.enableOverhealShield();
      host.stats.addModifier({ id: 'card_blood_ls', sourceId: 'blood_shield_loop', stat: 'lifesteal', kind: 'flat', value: 0.12 });
      let accum = 0;
      host.bus.register({
        id: 'card_blood_nova',
        sourceId: 'blood_shield_loop',
        event: 'OnHeal',
        icdSec: 0.5,
        handler: ({ amount, overflow, ctx }) => {
          accum += amount + overflow;
          if (accum >= 90) {
            accum = 0;
            const pos = host.getPlayerPos();
            host.triggerExplosion(pos.x, pos.y, 230, host.getPlayerDamage() * 2.2 + pos.maxHp * 0.3, 0xff2e63, false, ctx);
          }
        },
      });
    },
  },

  // ===== 3. 血牛反伤流 =====
  {
    id: 'titan_body',
    name: '巨像血牛',
    emoji: '🗿',
    tier: 'gold',
    starter: true,
    tags: ['tank'],
    stackable: true,
    desc: '最大生命 <strong>+70%</strong>、体型增大 20%，且 <strong>15% 最大生命转化为攻击力</strong>！',
    attach(host, stacks) {
      host.stats.addModifier({ id: 'card_titan_hp', sourceId: 'titan_body', stat: 'maxHp', kind: 'pct', value: 0.7 * stacks });
      host.stats.addModifier({ id: 'card_titan_scale', sourceId: 'titan_body', stat: 'scale', kind: 'pct', value: 0.2 * stacks });
      host.stats.addConvert({ id: 'card_titan_conv', sourceId: 'titan_body', from: 'maxHp', to: 'damage', ratio: 0.15 * stacks });
    },
  },
  {
    id: 'thorn_armor',
    name: '尖刺反伤甲',
    emoji: '🦔',
    tier: 'silver',
    tags: ['tank'],
    stackable: true,
    desc: '护甲 +12%；每次受击（护盾吸收也算）向四周爆射 <strong>10 枚穿透血刃</strong>！',
    attach(host, stacks) {
      host.stats.addModifier({ id: 'card_thorn_arm', sourceId: 'thorn_armor', stat: 'armor', kind: 'flat', value: 0.12 * stacks });
      host.bus.register({
        id: 'card_thorn_nova',
        sourceId: 'thorn_armor',
        event: 'OnDamaged',
        icdSec: 0.25,
        handler: ({ ctx }) => {
          const pos = host.getPlayerPos();
          host.fireThornNova(10 * stacks, host.getPlayerDamage() + pos.maxHp * 0.28, ctx);
        },
      });
    },
  },
  {
    id: 'cheng_rage',
    name: '绝境狂回血',
    emoji: '💢',
    tier: 'gold',
    starter: true,
    tags: ['tank'],
    stackable: false,
    desc: '血越少攻速和伤害越高；半血以下浑身冒绿光，每秒狂回 <strong>11% 已损生命</strong> + 25% 减伤！',
    attach(host) {
      host.enableLowHpRage();
    },
  },
  {
    id: 'titan_quake',
    name: '泰坦震地体',
    emoji: '👑',
    tier: 'prismatic',
    tags: ['tank'],
    stackable: false,
    desc: '最大生命 +100、减伤 +20%；每 <strong>2.4 秒</strong>自动轰出金色泰坦震地波并眩晕周围怪！',
    attach(host) {
      host.stats.addModifier({ id: 'card_quake_hp', sourceId: 'titan_quake', stat: 'maxHp', kind: 'flat', value: 100 });
      host.stats.addModifier({ id: 'card_quake_arm', sourceId: 'titan_quake', stat: 'armor', kind: 'flat', value: 0.2 });
      let timer = 2.4;
      host.bus.register({
        id: 'card_quake_tick',
        sourceId: 'titan_quake',
        event: 'OnTick',
        handler: ({ dt, ctx }) => {
          timer -= dt;
          if (timer <= 0) {
            timer = 2.4;
            const pos = host.getPlayerPos();
            host.triggerExplosion(pos.x, pos.y, 215, host.getPlayerDamage() * 1.3 + pos.maxHp * 0.5, 0xffbe33, true, ctx);
          }
        },
      });
    },
  },

  // ===== 4. 雷电死光流 =====
  {
    id: 'chain_lightning',
    name: '连锁闪电',
    emoji: '⚡',
    tier: 'silver',
    starter: true,
    tags: ['storm'],
    stackable: true,
    desc: '暴击或每第 3 次命中，释放一道在 <strong>5 名敌人间弹跳</strong>的高压闪电链！',
    attach(host, stacks) {
      let hitCounter = 0;
      host.bus.register({
        id: 'card_chain_hit',
        sourceId: 'chain_lightning',
        event: 'OnHit',
        icdSec: 0.06,
        handler: ({ enemyId, isCrit, ctx }) => {
          if (ctx.tags.has('lightning') || ctx.procCoeff <= 0) return;
          hitCounter++;
          if (isCrit || hitCounter % 3 === 0) {
            const mult = host.hasAwakening('awaken_storm') ? 1.5 : 1.0;
            host.triggerChainLightning(enemyId, host.getPlayerDamage() * (0.9 + 0.4 * stacks) * mult, 5, ctx);
          }
        },
      });
    },
  },
  {
    id: 'corpse_explode',
    name: '连环尸爆',
    emoji: '💣',
    tier: 'gold',
    starter: true,
    tags: ['storm'],
    stackable: true,
    desc: '击杀敌人立刻触发<strong>烈焰爆炸</strong>（40% 目标最大生命 + 攻击），炸死旁怪继续连锁引爆！',
    attach(host, stacks) {
      host.bus.register({
        id: 'card_corpse_kill',
        sourceId: 'corpse_explode',
        event: 'OnKill',
        handler: ({ enemyMaxHp, x, y, ctx }) => {
          const dmg = enemyMaxHp * 0.4 + host.getPlayerDamage() * (1.2 + 0.6 * stacks);
          host.triggerExplosion(x, y, 130, dmg, 0xff772e, false, ctx);
        },
      });
    },
  },
  {
    id: 'triple_laser',
    name: '三联折射死光',
    emoji: '🌈',
    tier: 'gold',
    starter: true,
    tags: ['storm'],
    stackable: true,
    desc: '每攻击 <strong>5 次</strong>或每次<strong>翻滚</strong>，朝瞄准方向齐射 <strong>3 道穿透死光</strong>！',
    attach(host, stacks) {
      const fire = (ctx: EffectContext) => {
        const mult = host.hasAwakening('awaken_storm') ? 1.5 : 1.0;
        host.fireTripleLasers(3 + (stacks - 1) * 2, host.getPlayerDamage() * 2.1 * mult, ctx);
      };
      host.bus.register({
        id: 'card_laser_atk',
        sourceId: 'triple_laser',
        event: 'OnAttack',
        handler: ({ attackIndex, ctx }) => {
          if (attackIndex % 5 === 0) fire(ctx);
        },
      });
      host.bus.register({
        id: 'card_laser_dash',
        sourceId: 'triple_laser',
        event: 'OnDash',
        handler: ({ ctx }) => fire(ctx),
      });
    },
  },
  {
    id: 'sky_thunder',
    name: '天雷审判',
    emoji: '🌩️',
    tier: 'prismatic',
    tags: ['storm'],
    stackable: false,
    desc: '每秒自动劈下 <strong>3 道追踪天雷</strong>，且暴击率 +15%、暴击伤害 <strong>+80%</strong>！',
    attach(host) {
      host.stats.addModifier({ id: 'card_thunder_cc', sourceId: 'sky_thunder', stat: 'critChance', kind: 'flat', value: 0.15 });
      host.stats.addModifier({ id: 'card_thunder_cm', sourceId: 'sky_thunder', stat: 'critMult', kind: 'flat', value: 0.8 });
      let timer = 1.0;
      host.bus.register({
        id: 'card_thunder_tick',
        sourceId: 'sky_thunder',
        event: 'OnTick',
        handler: ({ dt, ctx }) => {
          timer -= dt;
          if (timer <= 0) {
            timer = 1.0;
            const mult = host.hasAwakening('awaken_storm') ? 1.5 : 1.0;
            host.triggerSkyThunder(3, host.getPlayerDamage() * 2.0 * mult, ctx);
          }
        },
      });
    },
  },

  // ===== 通用整活棱彩卡 =====
  {
    id: 'mirror_clone',
    name: '像素镜像分身',
    emoji: '👥',
    tier: 'prismatic',
    tags: ['rapid', 'storm'],
    stackable: false,
    desc: '召唤 <strong>1 名常驻像素分身</strong>伴随左右，同步模仿你的射击方向并继承分裂与弹射！',
    attach(host) {
      host.enableClone();
    },
  },
  {
    id: 'roll_vortex',
    name: '翻滚黑洞',
    emoji: '🕳️',
    tier: 'gold',
    tags: ['vamp', 'tank'],
    stackable: true,
    desc: '每次<strong>翻滚 (Space)</strong> 原地生成引力黑洞聚怪撕裂，同时立即获得 <strong>18% 护盾</strong>！',
    attach(host, stacks) {
      host.bus.register({
        id: 'card_vortex_dash',
        sourceId: 'roll_vortex',
        event: 'OnDash',
        handler: ({ startX, startY, ctx }) => {
          const pos = host.getPlayerPos();
          host.grantShield(pos.maxHp * 0.18);
          host.spawnVortex(startX, startY, 155 + (stacks - 1) * 30, 3.0, host.getPlayerDamage() * (0.7 + 0.3 * stacks), ctx);
        },
      });
    },
  },
];

export function countCardTags(owned: readonly CardDef[]): Record<BuildTag, number> {
  const counts: Record<BuildTag, number> = { rapid: 0, vamp: 0, tank: 0, storm: 0 };
  for (const c of owned) {
    for (const t of c.tags) counts[t]++;
  }
  return counts;
}

export function getActiveAwakenings(owned: readonly CardDef[]): AwakeningDef[] {
  const counts = countCardTags(owned);
  return AWAKENINGS.filter((a) => counts[a.tag] >= a.need);
}

export function previewNewAwakenings(owned: readonly CardDef[], candidate: CardDef): AwakeningDef[] {
  const before = new Set(getActiveAwakenings(owned).map((a) => a.id));
  return getActiveAwakenings([...owned, candidate]).filter((a) => !before.has(a.id));
}

export function rollStarterCards(rng: SeededRNG): CardDef[] {
  const tags: BuildTag[] = rng.shuffle<BuildTag>(['rapid', 'vamp', 'tank', 'storm']).slice(0, 3);
  return tags.map((t) => {
    const pool = CARDS.filter((c) => c.starter && c.tags.includes(t));
    return rng.pick(pool);
  });
}

export function rollDraftCards(
  rng: SeededRNG,
  floorIndex: number,
  owned: readonly CardDef[],
  guaranteedHighTier: boolean
): CardDef[] {
  const ownedIds = new Set(owned.map((c) => c.id));
  const countsById = new Map<string, number>();
  for (const c of owned) countsById.set(c.id, (countsById.get(c.id) ?? 0) + 1);
  const tagCounts = countCardTags(owned);

  const eligible = CARDS.filter((c) => {
    if (!c.stackable && ownedIds.has(c.id)) return false;
    if (c.stackable && (countsById.get(c.id) ?? 0) >= 3) return false;
    return true;
  });

  let pPrism = floorIndex >= 3 ? 0.42 : floorIndex >= 2 ? 0.3 : 0.2;
  let pGold = 0.48;

  const picked: CardDef[] = [];
  const usedIds = new Set<string>();

  const pickWeighted = (pool: CardDef[]): CardDef | null => {
    const avail = pool.filter((c) => !usedIds.has(c.id));
    if (avail.length === 0) return null;
    const weights = avail.map((c) => {
      let w = 1.0;
      for (const t of c.tags) {
        if (tagCounts[t] === 2) w += 2.2;
        else if (tagCounts[t] === 1) w += 1.3;
        else if (tagCounts[t] >= 3) w += 0.6;
      }
      return w;
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let r = rng.next() * total;
    for (let i = 0; i < avail.length; i++) {
      r -= weights[i];
      if (r <= 0) return avail[i];
    }
    return avail[avail.length - 1];
  };

  for (let slot = 0; slot < 3; slot++) {
    let tier: CardTier;
    if (slot === 0 && guaranteedHighTier) {
      tier = rng.chance(0.65) ? 'prismatic' : 'gold';
    } else {
      const r = rng.next();
      tier = r < pPrism ? 'prismatic' : r < pPrism + pGold ? 'gold' : 'silver';
    }
    let card = pickWeighted(eligible.filter((c) => c.tier === tier));
    if (!card) card = pickWeighted(eligible);
    if (card) {
      picked.push(card);
      usedIds.add(card.id);
    }
  }
  return picked;
}
