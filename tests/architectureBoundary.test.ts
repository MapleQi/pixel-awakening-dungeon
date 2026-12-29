import { describe, expect, it } from 'vitest';
import uiAtlas from '../src/assets/ui_atlas.json';
import { LAB_FLOORS } from '../src/content/dungeon/ch2Floors';
import { supplyOffers } from '../src/content/crafting/crafting';
import { CH1_FLOORS } from '../src/content/dungeon/ch1Floors';
import { ENEMIES } from '../src/content/enemies';
import { ALL_EQUIP_SLOTS, ITEM_TEMPLATES } from '../src/content/items/items';
import { PETS } from '../src/content/pets';
import { MAIN_QUESTS } from '../src/content/quests/quests';
import { getAllMaterials, getRegisteredActs } from '../src/content/registry/actRegistry';
import { FIXED_SKILL_LIST, ULTIMATE_SKILL_LIST } from '../src/content/skills/skills';
import { VOXEL_ENTITY_KEYS } from '../src/render/voxel/voxelMobFactory';

const SIM_SOURCE_MODULES = import.meta.glob('../src/sim/**/*.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const LEGACY_SPIRE_FILES = import.meta.glob('../src/**/spireEvents.ts', { eager: false });
const LEGACY_SPIRE_MODAL = import.meta.glob('../src/**/SpireChoiceModal.tsx', { eager: false });

describe('Architecture Boundary & Content Integrity (Chapter 1 Benchmark)', () => {
  it('enforces pure headless src/sim/ with zero rendering, React, DOM, audio, or storage imports', () => {
    const entries = Object.entries(SIM_SOURCE_MODULES);
    expect(entries.length).toBeGreaterThanOrEqual(15);

    const forbiddenPatterns: Array<{ label: string; regex: RegExp }> = [
      { label: 'pixi.js import', regex: /from\s+['"]pixi\.js['"]/ },
      { label: 'three import', regex: /from\s+['"]three['"]/ },
      { label: 'react import', regex: /from\s+['"]react(-dom)?['"]/ },
      { label: 'render layer import', regex: /from\s+['"][^'"]*\/render\// },
      { label: 'ui layer import', regex: /from\s+['"][^'"]*\/ui\// },
      { label: 'audio layer import', regex: /from\s+['"][^'"]*\/audio\// },
      { label: 'DOM window/document usage', regex: /\b(window|document|localStorage)\b/ },
    ];

    const violations: string[] = [];
    for (const [file, src] of entries) {
      for (const rule of forbiddenPatterns) {
        if (rule.regex.test(src)) {
          violations.push(`${file} violated [${rule.label}]`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('verifies every content reference resolves to valid 3D voxel rigs, UI atlas icons, and Chapter 1 materials', () => {
    const uiKeys = new Set(Object.keys(uiAtlas.frames));
    const allMaterials = getAllMaterials();
    const errors: string[] = [];

    // 1. Deleted legacy Spire files stay deleted
    expect(Object.keys(LEGACY_SPIRE_FILES)).toEqual([]);
    expect(Object.keys(LEGACY_SPIRE_MODAL)).toEqual([]);

    // 2. Equip slots are strictly the 6 directive slots (incl. legs, no hands)
    expect(ALL_EQUIP_SLOTS).toEqual(['weapon', 'head', 'body', 'legs', 'feet', 'accessory']);

    // 3. Acts, Towns, Chapters
    for (const act of getRegisteredActs()) {
      for (const npc of act.townDef.npcs) {
        if (!VOXEL_ENTITY_KEYS.has(npc.spriteKey)) {
          errors.push(`Town NPC ${npc.id} missing 3D voxel rig: ${npc.spriteKey}`);
        }
      }
      for (const prop of act.townDef.decorProps) {
        if (!VOXEL_ENTITY_KEYS.has(prop.spriteKey)) {
          errors.push(`Town prop missing 3D voxel rig: ${prop.spriteKey}`);
        }
      }
      for (const ch of act.chapters) {
        if (!VOXEL_ENTITY_KEYS.has(ch.bossId)) errors.push(`Chapter ${ch.id} missing boss rig: ${ch.bossId}`);
      }
    }

    // 4. All 8 Old Library floors reference valid enemies with 3D rigs
    for (const fl of [...CH1_FLOORS, ...LAB_FLOORS]) {
      for (const seg of fl.segments) {
        for (const sp of seg.spawns) {
          const def = ENEMIES[sp.defId];
          if (!def) errors.push(`Floor ${fl.floor} references missing enemy: ${sp.defId}`);
          else if (!VOXEL_ENTITY_KEYS.has(def.spriteKey)) {
            errors.push(`Enemy ${def.id} missing 3D voxel rig: ${def.spriteKey}`);
          }
        }
      }
    }

    // 5. Items, Materials, Shop, Skills, Pets, Quests
    for (const tpl of ITEM_TEMPLATES) {
      if (!uiKeys.has(tpl.iconKey)) errors.push(`ItemTemplate ${tpl.id} missing UI iconKey: ${tpl.iconKey}`);
      if (tpl.spriteKey && !VOXEL_ENTITY_KEYS.has(tpl.spriteKey)) {
        errors.push(`ItemTemplate ${tpl.id} missing 3D weapon key: ${tpl.spriteKey}`);
      }
    }
    for (const mat of Object.values(allMaterials)) {
      if (!uiKeys.has(mat.iconKey)) errors.push(`Material ${mat.id} missing UI iconKey: ${mat.iconKey}`);
    }
    const SHOP_OFFERS = [...supplyOffers(false), ...supplyOffers(true)];
    for (const offer of SHOP_OFFERS) {
      if (!uiKeys.has(offer.iconKey)) errors.push(`ShopOffer ${offer.id} missing UI iconKey: ${offer.iconKey}`);
    }
    for (const sk of [...FIXED_SKILL_LIST, ...ULTIMATE_SKILL_LIST]) {
      if (!uiKeys.has(sk.iconKey)) errors.push(`Skill ${sk.id} missing UI iconKey: ${sk.iconKey}`);
    }
    // Lina strictly does NOT sell gems!
    expect(SHOP_OFFERS.every((o) => o.kind === 'potion')).toBe(true);
    for (const pet of PETS) {
      if (!VOXEL_ENTITY_KEYS.has(pet.spriteKey)) errors.push(`Pet ${pet.id} missing 3D rig: ${pet.spriteKey}`);
    }
    for (const q of MAIN_QUESTS) {
      for (const ln of [...q.introDialogue, ...q.completeDialogue]) {
        if (!VOXEL_ENTITY_KEYS.has(ln.avatarKey)) errors.push(`Quest ${q.id} missing avatar rig: ${ln.avatarKey}`);
      }
    }

    expect(errors).toEqual([]);
  });
});
