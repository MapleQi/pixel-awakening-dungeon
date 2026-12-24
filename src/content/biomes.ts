import { BiomeId } from '../sim/core/types';

export interface BiomeDef {
  id: BiomeId;
  name: string;
  subtitle: string;
  bossId: string;
  enemyPool: string[];
  elitePool: string[];
  palette: {
    voidBg: number;
    floorTones: number[];
    grout: number;
    wallTop: number;
    wallTrim: number;
    wallFace: number;
    wallBrick: number;
    pillarTop: number;
    pillarFace: number;
    torchGlow: number;
    gateColor: number;
    portalColor: number;
  };
}

export const BIOMES: Record<BiomeId, BiomeDef> = {
  crypt_stone: {
    id: 'crypt_stone',
    name: '第一层 · 石砖地牢',
    subtitle: '探索连通房间，寻找宝箱与祭坛，击败重炮王开启下一层传送门！',
    bossId: 'boss_cannon',
    enemyPool: ['slime', 'goblin', 'skeleton'],
    elitePool: ['minotaur'],
    palette: {
      voidBg: 0x13101c,
      floorTones: [0x2c273c, 0x302b42, 0x2a2538, 0x332d45],
      grout: 0x201b2e,
      wallTop: 0x473f61,
      wallTrim: 0x675b8c,
      wallFace: 0x332c47,
      wallBrick: 0x413859,
      pillarTop: 0x574c75,
      pillarFace: 0x322b47,
      torchGlow: 0xffaa38,
      gateColor: 0x48f5ff,
      portalColor: 0x7b5cff,
    },
  },
  void_tomb: {
    id: 'void_tomb',
    name: '第二层 · 幽紫墓穴',
    subtitle: '亡灵与虚空法师游荡于墓室之中，直面骸骨死灵领主！',
    bossId: 'boss_necro',
    enemyPool: ['skeleton', 'mage', 'imp', 'goblin'],
    elitePool: ['minotaur', 'mage'],
    palette: {
      voidBg: 0x110b1c,
      floorTones: [0x261d38, 0x2b2040, 0x231a34, 0x302347],
      grout: 0x181126,
      wallTop: 0x4c346e,
      wallTrim: 0x7a56ad,
      wallFace: 0x31204a,
      wallBrick: 0x402a61,
      pillarTop: 0x5f428a,
      pillarFace: 0x31204a,
      torchGlow: 0xb86bff,
      gateColor: 0xd066ff,
      portalColor: 0x48f5ff,
    },
  },
  inferno_lair: {
    id: 'inferno_lair',
    name: '第三层 · 炼狱龙巢',
    subtitle: '炽热的终极试炼！用你成型的逆天怪物迎战炼狱红龙！',
    bossId: 'boss_dragon',
    enemyPool: ['imp', 'mage', 'minotaur', 'skeleton'],
    elitePool: ['minotaur'],
    palette: {
      voidBg: 0x1a0c10,
      floorTones: [0x331f24, 0x382228, 0x2e1b20, 0x3d252b],
      grout: 0x211216,
      wallTop: 0x633339,
      wallTrim: 0x994b53,
      wallFace: 0x422126,
      wallBrick: 0x542a30,
      pillarTop: 0x753c43,
      pillarFace: 0x422126,
      torchGlow: 0xff5a2b,
      gateColor: 0xff6b35,
      portalColor: 0xffd452,
    },
  },
};
