import { describe, expect, it } from 'vitest';
import uiAtlas from '../src/assets/ui_atlas.json';
import v6HeroAtlas from '../src/assets/v6_hero_atlas.json';
import v6WorldAtlas from '../src/assets/v6_world_atlas.json';
import v6TilesetAtlas from '../src/assets/v6_tileset_atlas.json';
import { CRAFT_RECIPES, GEM_SPECS, SHOP_OFFERS } from '../src/content/crafting/crafting';
import { ENEMIES } from '../src/content/enemies';
import { ITEM_SETS, ITEM_TEMPLATES, MECHANIC_RUNES } from '../src/content/items/items';
import { PETS } from '../src/content/pets';
import { MAIN_QUESTS } from '../src/content/quests/quests';
import { getAllMaterials, getRegisteredActs } from '../src/content/registry/actRegistry';
import { GEAR_CATALOG } from '../src/content/shop/gearShop';
import { SPIRE_BLESSINGS, SPIRE_EVENTS } from '../src/content/spire/spireEvents';
import { TITLES } from '../src/content/titles';
import { WEAPON_ATTACK_DEFS } from '../src/content/weapons/attackDefs';

const SIM_SOURCE_MODULES = import.meta.glob('../src/sim/**/*.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

function collectBaseSpriteKeys(frames: Record<string, unknown>): Set<string> {
  const baseKeys = new Set<string>();
  for (const frameName of Object.keys(frames)) {
    baseKeys.add(frameName);
    const clipMatch = frameName.match(/^(.+)_(idle|walk|attack)_\d+$/);
    if (clipMatch) {
      baseKeys.add(clipMatch[1]);
      continue;
    }
    const idxMatch = frameName.match(/^(.+)_\d+$/);
    if (idxMatch) {
      baseKeys.add(idxMatch[1]);
    }
  }
  return baseKeys;
}

describe('V4 Architecture Boundaries & Referential Integrity', () => {
  it('enforces 100% pure headless simulation in src/sim/ (zero Pixi, React, UI, Audio, or DOM imports)', () => {
    const entries = Object.entries(SIM_SOURCE_MODULES);
    expect(entries.length).toBeGreaterThanOrEqual(15);

    const forbiddenPatterns: Array<{ label: string; regex: RegExp }> = [
      { label: 'pixi.js import', regex: /from\s+['"]pixi\.js['"]/ },
      { label: 'react import', regex: /from\s+['"]react(-dom)?['"]/ },
      { label: 'render layer import', regex: /from\s+['"][^'"]*\/render(\/|['"])/ },
      { label: 'ui layer import', regex: /from\s+['"][^'"]*\/ui(\/|['"])/ },
      { label: 'audio layer import', regex: /from\s+['"][^'"]*\/audio(\/|['"])/ },
      { label: 'window global', regex: /\bwindow\./ },
      { label: 'document global', regex: /\bdocument\./ },
      { label: 'AudioContext global', regex: /\bAudioContext\b/ },
      { label: 'localStorage global', regex: /\blocalStorage\b/ },
    ];

    const violations: string[] = [];
    for (const [relPath, content] of entries) {
      for (const rule of forbiddenPatterns) {
        if (rule.regex.test(content)) {
          violations.push(`${relPath} violated [${rule.label}]`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('validates complete referential integrity across Acts, Town, Chapters, Items, Recipes, Enemies, Quests, and V6 Split Atlases', () => {
    const uiFrames = new Set(Object.keys(uiAtlas.frames));
    const act1Sprites = collectBaseSpriteKeys({ ...v6HeroAtlas.frames, ...v6WorldAtlas.frames });
    expect(Object.keys(v6TilesetAtlas.frames).length).toBe(16);
    const allMaterials = getAllMaterials();
    const itemById = new Map(ITEM_TEMPLATES.map((t) => [t.id, t]));
    const petById = new Set(PETS.map((p) => p.id));
    const titleById = new Set(TITLES.map((t) => t.id));
    const runeById = new Set(Object.keys(MECHANIC_RUNES));

    const acts = getRegisteredActs();
    expect(acts.length).toBeGreaterThanOrEqual(1);

    for (const act of acts) {
      // Town NPCs & architectural props must resolve in split atlas
      expect(act.townDef.npcs.length).toBeGreaterThan(0);
      for (const npc of act.townDef.npcs) {
        expect(act1Sprites.has(npc.spriteKey), `Town NPC sprite missing: ${npc.spriteKey}`).toBe(true);
      }
      for (const prop of act.townDef.decorProps) {
        expect(act1Sprites.has(prop.spriteKey), `Town prop sprite missing: ${prop.spriteKey}`).toBe(true);
      }

      // Materials must resolve UI icons
      for (const mat of Object.values(act.materials)) {
        expect(uiFrames.has(mat.iconKey), `Material icon missing in ui_atlas: ${mat.iconKey}`).toBe(true);
      }

      // Chapters must reference valid biomes, enemies, bosses, and materials
      expect(act.chapters.length).toBeGreaterThan(0);
      for (const ch of act.chapters) {
        expect(act.biomes[ch.biomeId], `Biome missing: ${ch.biomeId}`).toBeDefined();
        const boss = ENEMIES[ch.bossId];
        expect(boss, `Boss enemy missing: ${ch.bossId}`).toBeDefined();
        expect(boss.isBoss).toBe(true);
        for (const enemyId of ch.monsterPool) {
          expect(ENEMIES[enemyId], `Monster pool enemy missing: ${enemyId}`).toBeDefined();
        }
        expect(allMaterials[ch.commonMaterialId], `Chapter material missing: ${ch.commonMaterialId}`).toBeDefined();
        expect(allMaterials[ch.bossCoreMaterialId], `Chapter boss core missing: ${ch.bossCoreMaterialId}`).toBeDefined();
        if (ch.setId) {
          expect(ITEM_SETS[ch.setId], `Chapter set missing: ${ch.setId}`).toBeDefined();
        }
      }
    }

    // Enemies
    for (const enemy of Object.values(ENEMIES)) {
      expect(act1Sprites.has(enemy.spriteKey), `Enemy sprite missing: ${enemy.spriteKey}`).toBe(true);
    }

    // Items & Weapons
    for (const tpl of ITEM_TEMPLATES) {
      expect(uiFrames.has(tpl.iconKey), `Item icon missing in ui_atlas: ${tpl.iconKey}`).toBe(true);
      if (tpl.spriteKey) {
        expect(act1Sprites.has(tpl.spriteKey), `Weapon sprite missing in act1_atlas: ${tpl.spriteKey}`).toBe(true);
      }
      if (tpl.setId) {
        expect(ITEM_SETS[tpl.setId], `Set missing for item ${tpl.id}: ${tpl.setId}`).toBeDefined();
      }
      if (tpl.defaultLegendaryTrait) {
        expect(
          runeById.has(tpl.defaultLegendaryTrait),
          `Legendary trait missing for ${tpl.id}: ${tpl.defaultLegendaryTrait}`
        ).toBe(true);
      }
      if (tpl.slot === 'weapon') {
        expect(tpl.weaponArchetype, `Weapon ${tpl.id} missing weaponArchetype`).toBeDefined();
        expect(WEAPON_ATTACK_DEFS[tpl.weaponArchetype!]).toBeDefined();
      }
    }

    // Craft Recipes
    for (const rcp of CRAFT_RECIPES) {
      expect(itemById.has(rcp.templateId), `Recipe template missing: ${rcp.templateId}`).toBe(true);
      for (const matId of Object.keys(rcp.materials)) {
        expect(allMaterials[matId], `Recipe material missing: ${matId}`).toBeDefined();
      }
    }

    // Shop Offers
    for (const offer of SHOP_OFFERS) {
      expect(uiFrames.has(offer.iconKey), `Shop icon missing: ${offer.iconKey}`).toBe(true);
      if (offer.kind === 'item') {
        expect(offer.templateId && itemById.has(offer.templateId), `Shop item template missing: ${offer.templateId}`).toBe(true);
      } else if (offer.kind === 'material') {
        expect(offer.materialId && Boolean(allMaterials[offer.materialId]), `Shop material missing: ${offer.materialId}`).toBe(true);
      } else if (offer.kind === 'gem') {
        expect(offer.gemColor && Boolean(GEM_SPECS[offer.gemColor]), `Shop gem color missing: ${offer.gemColor}`).toBe(true);
      }
    }

    // Dedicated Gear Merchant Catalog
    expect(GEAR_CATALOG.length).toBeGreaterThanOrEqual(20);
    for (const offer of GEAR_CATALOG) {
      expect(itemById.has(offer.templateId), `Gear catalog template missing: ${offer.templateId}`).toBe(true);
    }
    expect(uiFrames.has('icon_ui_armory')).toBe(true);

    // Verify V6 20-frame Hero animation clips & core world entities
    for (let i = 0; i < 4; i++) expect(v6HeroAtlas.frames).toHaveProperty(`hero_idle_${i}`);
    for (let i = 0; i < 8; i++) expect(v6HeroAtlas.frames).toHaveProperty(`hero_run_${i}`);
    for (const k of ['hero_atk1_0', 'hero_atk1_1', 'hero_atk2_0', 'hero_atk2_1', 'hero_atk3_0', 'hero_atk3_1', 'hero_dash_0', 'hero_cast_0', 'student_0']) {
      expect(v6HeroAtlas.frames, `Missing V6 Hero frame ${k}`).toHaveProperty(k);
    }
    for (const k of ['npc_mentor_0', 'npc_blacksmith_0', 'npc_merchant_0', 'npc_armorer_0', 'wpn_pen_blade_0', 'wpn_cube_gun_0', 'wpn_alch_cannon_0', 'wpn_star_staff_0', 'portal_blackhole_0', 'portal_dungeon_0', 'portal_tower_0']) {
      expect(v6WorldAtlas.frames, `Missing V6 World sprite ${k}`).toHaveProperty(k);
    }

    // Runes, Gems, Spire Events & Blessings, Pets, Quests
    for (const rune of Object.values(MECHANIC_RUNES)) {
      expect(uiFrames.has(rune.iconKey), `Rune icon missing: ${rune.iconKey}`).toBe(true);
    }
    for (const gem of Object.values(GEM_SPECS)) {
      expect(uiFrames.has(gem.iconKey), `Gem icon missing: ${gem.iconKey}`).toBe(true);
    }
    for (const ev of Object.values(SPIRE_EVENTS)) {
      expect(uiFrames.has(ev.iconKey), `Spire event icon missing: ${ev.iconKey}`).toBe(true);
    }
    for (const bl of SPIRE_BLESSINGS) {
      expect(uiFrames.has(bl.iconKey), `Spire blessing icon missing: ${bl.iconKey}`).toBe(true);
    }
    for (const pet of PETS) {
      expect(act1Sprites.has(pet.spriteKey), `Pet sprite missing: ${pet.spriteKey}`).toBe(true);
    }
    for (const quest of MAIN_QUESTS) {
      for (const line of [...quest.introDialogue, ...quest.completeDialogue]) {
        expect(act1Sprites.has(line.avatarKey), `Quest dialogue avatar missing: ${line.avatarKey}`).toBe(true);
      }
      if (quest.rewards.materials) {
        for (const matId of Object.keys(quest.rewards.materials)) {
          expect(allMaterials[matId], `Quest material reward missing: ${matId}`).toBeDefined();
        }
      }
      if (quest.rewards.petId) expect(petById.has(quest.rewards.petId)).toBe(true);
      if (quest.rewards.titleId) expect(titleById.has(quest.rewards.titleId)).toBe(true);
      if (quest.rewards.runeId) expect(runeById.has(quest.rewards.runeId)).toBe(true);
    }
  });
});
