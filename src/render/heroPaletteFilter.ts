import { Filter, GlProgram, UniformGroup } from 'pixi.js';
import { HeroPaletteId } from '../sim/rpg/types';

interface PaletteSpec {
  /** Target [hue(0..1), satMult, valMult] for the midnight-navy coat & starry cape cloth. */
  cloth: [number, number, number];
  /** Target [hue(0..1), satMult, valMult] for the crimson cape inner lining. */
  lining: [number, number, number];
  /** Target [hue(0..1), satMult, valMult] for the golden epaulettes, trim & knee guards. */
  trim: [number, number, number];
}

const PALETTE_SPECS: Record<HeroPaletteId, PaletteSpec> = {
  academy_default: {
    cloth: [0.615, 1.0, 1.0],
    lining: [0.985, 1.0, 1.0],
    trim: [0.118, 1.0, 1.0],
  },
  // 书库学者 · 秘银星蓝礼袍 (Bright royal azure cloth + frost-ice lining + gleaming mithril silver trim!)
  librarian: {
    cloth: [0.565, 1.24, 1.24],
    lining: [0.545, 0.44, 1.48],
    trim: [0.57, 0.22, 1.12],
  },
  // 炼金过载 · 翡翠实验大衣 (Deep alchemist emerald cloth + luminous amber-jade lining + burnished copper trim!)
  alchemist: {
    cloth: [0.415, 1.1, 1.1],
    lining: [0.24, 1.06, 1.32],
    trim: [0.068, 1.04, 0.94],
  },
  // 铁血配重 · 玄红重装战袍 (Charcoal-crimson battlecoat + blazing ember lining + dark forged steel trim!)
  iron_guard: {
    cloth: [0.968, 0.88, 1.02],
    lining: [0.072, 1.16, 1.38],
    trim: [0.59, 0.16, 0.95],
  },
  // 钟楼时律 · 皇室星紫圣袍 (Regal amethyst-violet robe + molten star-gold lining + radiant chronos gold trim!)
  chronos: {
    cloth: [0.748, 1.16, 1.2],
    lining: [0.125, 1.08, 1.54],
    trim: [0.125, 1.14, 1.15],
  },
};

const PALETTE_VERTEX = /* glsl */ `
in vec2 aPosition;
out vec2 vTextureCoord;
out float vSpriteY;

uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;

vec4 filterVertexPosition( void )
{
    vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
    position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
    position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
    return vec4(position, 0.0, 1.0);
}

vec2 filterTextureCoord( void )
{
    return aPosition * (uOutputFrame.zw * uInputSize.zw);
}

void main(void)
{
    gl_Position = filterVertexPosition();
    vTextureCoord = filterTextureCoord();
    vSpriteY = aPosition.y;
}
`;

const PALETTE_FRAGMENT = /* glsl */ `
in vec2 vTextureCoord;
in float vSpriteY;
out vec4 finalColor;

uniform sampler2D uTexture;

uniform float uApplyOutfit;
uniform float uHeadCutY;
uniform vec3 uClothHSV;
uniform vec3 uLiningHSV;
uniform vec3 uTrimHSV;
uniform float uTintBlade;
uniform float uBladeHue;
uniform float uBladeSat;

vec3 rgb2hsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  float e = 1.0e-5;
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}

vec3 hsv2rgb(vec3 c) {
  vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
  return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
}

void main() {
  vec4 tex = texture(uTexture, vTextureCoord);
  if (tex.a < 0.01) {
    finalColor = vec4(0.0);
    return;
  }

  // Un-premultiply PixiJS alpha before HSV classification
  vec3 rgb = clamp(tex.rgb / tex.a, 0.0, 1.0);
  vec3 hsv = rgb2hsv(rgb);
  float h = hsv.x;
  float s = hsv.y;
  float v = hsv.z;

  // Preserve crisp dark pixel-art ink outlines (#141024) unconditionally
  float inkSafe = smoothstep(0.14, 0.20, v);

  // Normalized sprite-local vertical coordinate passed per-vertex (0 = top of head, 1 = bottom of boots)
  float spriteY = clamp(vSpriteY, 0.0, 1.0);
  float bodyMask = smoothstep(uHeadCutY - 0.03, uHeadCutY + 0.03, spriteY) * inkSafe;

  vec3 outRgb = rgb;

  if (uApplyOutfit > 0.5 && bodyMask > 0.001) {
    // Zone 1: Midnight-navy coat & starry outer cape (hue 198..264 deg)
    float navyH = smoothstep(0.545, 0.575, h) * (1.0 - smoothstep(0.715, 0.755, h));
    float navyMask = navyH * smoothstep(0.20, 0.30, s) * bodyMask;

    // Zone 2: Crimson cape inner lining (hue >= 324 deg or <= 16 deg, mid-dark value)
    float redH = max(smoothstep(0.895, 0.925, h), 1.0 - smoothstep(0.035, 0.058, h));
    float redMask = redH * smoothstep(0.32, 0.44, s) * (1.0 - smoothstep(0.64, 0.74, v)) * bodyMask;

    // Zone 3: Golden epaulettes, trim & knee guards (hue 34..62 deg, high sat > 0.44 so warm skin stays untouched!)
    float goldH = smoothstep(0.092, 0.106, h) * (1.0 - smoothstep(0.165, 0.185, h));
    float goldMask = goldH * smoothstep(0.43, 0.53, s) * smoothstep(0.26, 0.36, v) * bodyMask;

    if (navyMask > 0.01) {
      vec3 mapped = hsv2rgb(vec3(uClothHSV.x, clamp(s * uClothHSV.y, 0.0, 1.0), clamp(v * uClothHSV.z, 0.0, 1.0)));
      outRgb = mix(outRgb, mapped, navyMask);
    }
    if (redMask > 0.01) {
      vec3 mapped = hsv2rgb(vec3(uLiningHSV.x, clamp(s * uLiningHSV.y, 0.0, 1.0), clamp(v * uLiningHSV.z, 0.0, 1.0)));
      outRgb = mix(outRgb, mapped, redMask);
    }
    if (goldMask > 0.01) {
      vec3 mapped = hsv2rgb(vec3(uTrimHSV.x, clamp(s * uTrimHSV.y, 0.0, 1.0), clamp(v * uTrimHSV.z, 0.0, 1.0)));
      outRgb = mix(outRgb, mapped, goldMask);
    }
  }

  // Dynamic sword-blade / smear energy tint during pen_blade combo frames for Epic/Legendary/Tier weapons!
  if (uTintBlade > 0.5) {
    float cyanH = smoothstep(0.46, 0.49, h) * (1.0 - smoothstep(0.555, 0.585, h));
    float bladeMask = cyanH * smoothstep(0.34, 0.46, s) * smoothstep(0.46, 0.58, v);
    if (bladeMask > 0.01) {
      vec3 bladeMapped = hsv2rgb(vec3(uBladeHue, clamp(mix(s, uBladeSat, 0.65), 0.0, 1.0), min(1.0, v * 1.05)));
      outRgb = mix(outRgb, bladeMapped, bladeMask * 0.92);
    }
  }

  finalColor = vec4(outRgb * tex.a, tex.a);
}
`;

function hexToHueSat(hex: number): [number, number] {
  const r = ((hex >> 16) & 255) / 255;
  const g = ((hex >> 8) & 255) / 255;
  const b = (hex & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d < 1e-4) return [0.54, 0.0];
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [h, max > 0 ? d / max : 0];
}

/**
 * PixiJS v8 GLSL Palette-Swap Filter for the 20-Frame 32-Bit HD-Pixel Protagonist:
 * Remaps coat cloth, cape inner lining, metallic trim, and melee blade energy in real time
 * across ALL 20 frames (0 extra textures!) while strictly preserving face, hair, skin, and
 * `#141024` pixel-art ink outlines.
 */
export class HeroPaletteFilter extends Filter {
  private readonly paletteUniforms: UniformGroup;
  private lastPaletteId: HeroPaletteId = 'academy_default';
  private lastHeadCutY = 0.34;
  private lastTintBlade = 0;
  private lastBladeColor = 0x38bdf8;

  constructor() {
    const paletteUniforms = new UniformGroup({
      uApplyOutfit: { value: 0, type: 'f32' },
      uHeadCutY: { value: 0.34, type: 'f32' },
      uClothHSV: { value: new Float32Array([0.615, 1.0, 1.0]), type: 'vec3<f32>' },
      uLiningHSV: { value: new Float32Array([0.985, 1.0, 1.0]), type: 'vec3<f32>' },
      uTrimHSV: { value: new Float32Array([0.118, 1.0, 1.0]), type: 'vec3<f32>' },
      uTintBlade: { value: 0, type: 'f32' },
      uBladeHue: { value: 0.54, type: 'f32' },
      uBladeSat: { value: 0.8, type: 'f32' },
    });

    const glProgram = GlProgram.from({
      vertex: PALETTE_VERTEX,
      fragment: PALETTE_FRAGMENT,
      name: 'hero-palette-swap-filter',
    });

    super({
      glProgram,
      resources: { paletteUniforms },
      padding: 0,
    });
    this.paletteUniforms = paletteUniforms;
  }

  configure(paletteId: HeroPaletteId, headCutY: number, tintBlade: boolean, bladeHex: number): boolean {
    const wantOutfit = paletteId !== 'academy_default';
    const wantBlade = tintBlade && bladeHex !== 0x38bdf8;
    const active = wantOutfit || wantBlade;
    if (!active) return false;

    const u = this.paletteUniforms.uniforms;
    let dirty = false;

    const applyVal = wantOutfit ? 1 : 0;
    if (u.uApplyOutfit !== applyVal || this.lastPaletteId !== paletteId) {
      this.lastPaletteId = paletteId;
      u.uApplyOutfit = applyVal;
      const spec = PALETTE_SPECS[paletteId];
      (u.uClothHSV as Float32Array).set(spec.cloth);
      (u.uLiningHSV as Float32Array).set(spec.lining);
      (u.uTrimHSV as Float32Array).set(spec.trim);
      dirty = true;
    }

    if (Math.abs(this.lastHeadCutY - headCutY) > 0.005) {
      this.lastHeadCutY = headCutY;
      u.uHeadCutY = headCutY;
      dirty = true;
    }

    const bladeVal = wantBlade ? 1 : 0;
    if (this.lastTintBlade !== bladeVal || this.lastBladeColor !== bladeHex) {
      this.lastTintBlade = bladeVal;
      this.lastBladeColor = bladeHex;
      u.uTintBlade = bladeVal;
      const [bh, bs] = hexToHueSat(bladeHex);
      u.uBladeHue = bh;
      u.uBladeSat = Math.max(0.55, bs);
      dirty = true;
    }

    if (dirty) this.paletteUniforms.update();
    return true;
  }
}
