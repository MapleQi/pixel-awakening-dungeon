# Arcane Academy Parchment & Brass Crest — Design Tokens

## 1. Material Color Palette

| Role | Token | Hex | Usage |
| :--- | :--- | :--- | :--- |
| Deep Library Ink | `--ink-void` | `#160e09` | Outer pixel outlines, canvas backdrop, modal borders |
| Dark Walnut | `--wood-dark` | `#2b1a11` | Modal header beams, HUD plaque base, recessed wood |
| Medium Walnut | `--wood-mid` | `#462b1b` | Beveled wooden buttons, toolbar frames, tabs |
| Warm Oak Highlight | `--wood-light` | `#6a442b` | Top bevel highlight on wood elements |
| Aged Parchment Light | `--parch-light` | `#f5e8cb` | Primary grimoire page center |
| Aged Parchment Base | `--parch-mid` | `#ead6ad` | Page surface, cards, inset panels |
| Aged Parchment Shade | `--parch-dark` | `#d8be8b` | Page borders, secondary wells, inactive tabs |
| Parchment Hairline | `--parch-rule` | `#b18d54` | Double-rule book borders, section dividers |
| Burnished Brass Light | `--brass-hi` | `#f1cf7a` | Corner rivets, active highlight, XP/pity shine |
| Burnished Brass Mid | `--brass-mid` | `#c8963e` | Plaque trims, slot borders, primary brass accents |
| Antique Brass Dark | `--brass-low` | `#80571d` | Brass underside shadow, engraved ticks |
| Crimson Wax Light | `--wax-hi` | `#c9383c` | Wax seal specular lip |
| Crimson Wax Base | `--wax-mid` | `#942126` | Primary CTA seal, close button, HP bar fill |
| Crimson Wax Deep | `--wax-low` | `#5c1014` | Hard bottom bevel of crimson seals |
| Forest Emerald Seal | `--emerald-seal` | `#246b46` | Safe-extract seal, positive buffs, ready states |
| Cobalt Arcane Ink | `--cobalt-ink` | `#1e4f86` | Secondary arcane highlight, shield fill, active quest |
| Primary Sepia Ink | `--ink-main` | `#29170d` | Body text & headings on parchment |
| Secondary Sepia Ink | `--ink-muted` | `#63462e` | Subtitles, meta labels, hints on parchment |
| Cream-Gold Ink | `--ink-cream` | `#f7ebd2` | Text on dark walnut / crimson wax surfaces |

## 2. Dual-Context Rarity Palette (Readable Everywhere!)

Equipment slots use dark recessed leather wells (`#2d1d13`) so bright heraldic borders pop,
while text printed directly on light parchment MUST use high-contrast ink shades:

| Rarity | Dark-Well / Glow Color (`--r-slot-*`) | Parchment Ink Color (`--r-ink-*`) |
| :--- | :--- | :--- |
| `common` | `#b8a992` (Warm Pewter) | `#5c4b39` (Charcoal Umber) |
| `uncommon` | `#4cb874` (Verdant Leaf) | `#1b693c` (Forest Emerald) |
| `rare` | `#4ea3e0` (Academy Sapphire) | `#184f8c` (Prussian Cobalt) |
| `epic` | `#b67ae8` (Amethyst Ink) | `#692a8c` (Royal Plum) |
| `legendary` | `#f0b942` (Sun-Forged Gold) | `#9e5606` (Burnished Ochre) |

## 3. Tactile Bevel & Frame Recipes

- **Hard Pixel Wood Frame**:
  ```css
  border: 2px solid var(--ink-void);
  box-shadow:
    inset 0 2px 0 rgba(241, 207, 122, 0.28),
    inset 0 -2px 0 rgba(15, 8, 4, 0.65),
    0 4px 0 rgba(16, 10, 6, 0.72);
  ```
- **Parchment Sheet Inner Rule**:
  ```css
  background: linear-gradient(180deg, var(--parch-light) 0%, var(--parch-mid) 100%);
  border: 2px solid var(--wood-mid);
  box-shadow:
    inset 0 0 0 1px var(--parch-rule),
    inset 0 0 24px rgba(128, 87, 29, 0.16);
  ```
- **Tactile Press Feedback**:
  On `:active`, shift down `translateY(2px)` and reduce hard bottom shadow from `0 3px 0` to `0 1px 0`—feeling like a physical brass/wooden stamp instead of a floaty SaaS button.
