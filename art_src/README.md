# External Pixel Art Drop-In Directory (`art_src/`)

Place handcrafted PNG sprites or Aseprite-exported horizontal strips inside an atlas folder
(`art_src/ui/`, `art_src/act1/`, or future `art_src/act2/`), then run:

```powershell
python scripts/generate_assets.py
```

## Naming Conventions
- **Single frame override or addition**: `<frame_name>.png` (e.g. `student_0.png`, `icon_ui_bag.png`)
- **Multi-frame horizontal strip**: `<sprite>_<clip>_strip<N>.png` (e.g. `student_walk_strip4.png` slices automatically into 4 equal frames `student_walk_0..3` and wires into `CompiledSpriteTextures.clips.walk`!)
- Any sprite without an external PNG automatically falls back to the procedural HD generator in `scripts/generate_assets.py`.
