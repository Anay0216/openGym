# openGym Full-Feature Promo Film — Delivery Notes

## Idea & Why
- **Idea**: Full-feature UI documentary + live Summit world climax locked to a 150 BPM (12 frames/beat) Heavenly Jumpstyle / Phonk track. Every rep, Indian meal, barcode scan, step, and check-in visibly drives the climber up `8,848m` Apex Peak.
- **Why**: Only `openGym` connects a ticked `100 kg × 8` Bench Press PR, `150+` Indian dishes, offline barcode memory, step/workout calorie burn, and Health Connect readiness into an `8,848m` mountain expedition.

## Beats & What Each Buys (`34.27s` = `1,028 frames`)
1. **Hook (0.00–3.20s)**: *"Every rep, meal, and step climbs `8,848m.`"* over a glowing obsidian ridge.
2. **Proof 1 — Workouts & PRs (3.20–8.00s)**: Cursor ticks `Bench Press · 100 kg × 8 · Set 4 · RPE 8.5 · Rest 90s` emerald, triggering `New PR · Bench Press` (`+185 XP`, `+120m climbed`, `+45 coins`).
3. **Proof 2 — 150+ Indian Meals & Combos (8.00–12.80s)**: `"daal bhat"` types into search → `Dal Bhat + Curd Thali` logs + `1-Tap Thali Combos`, `Bhindi & Sabzis`, `Roti & Parathas`, `South Indian Tiffin`.
4. **Proof 3 — Barcode Scanner & Offline Label Memory (12.80–17.60s)**: Barcode `8901262150125` resolves `Amul Malai Paneer (100g) · 265 kcal · 18.3g Protein` + `Custom Offline Barcode & Label Memory` (`ML Kit Camera Scan`, `OpenFoodFacts Lookup`, `Label Text Parser`).
5. **Proof 4 — Step Burn & Protein Target Coach (17.60–22.40s)**: `11,420 Steps (8.6 km)` + `742 kcal Steps + Workout Burn` + `+180 kcal Live Net Balance` + `Protein Target Coach: 118g / 120g` + 1-tap Indian protein swaps.
6. **Proof 5 — Daily Form, Readiness & Health Connect (22.40–26.40s)**: `Readiness 92/100 · Peak` (`Sleep 5 · Energy 4 · Soreness 2 · Stress 2`), `Health Connect`, `NutritionRecord Write-Back`, `100% Local-First Privacy`.
7. **Hero Climax — Summit Expedition (26.40–32.80s)**: Full-screen animated `<canvas>` mountain panorama (`3,500m → 8,848m Apex Peak · Mythic League · ★1 Ascension`) with `9 Altitude Camps`, `8 Gear Items (Lv 1–3)`, `3 Weekly Bosses`, and `STR 84 · END 79 · CON 88`.
8. **Resolve (32.80–34.27s)**: Hard cut to `openGym` mark + wordmark (`1.03s` resolved hold).

## Real vs Illustrative
- **Real**: `openGym` dark OLED palette, `Inter` typography, `150+` Indian dishes, `8901262150125` Amul Malai Paneer barcode, custom offline barcode/label parser, step/workout calorie formulas, Health Connect `NutritionRecord` sync, and Summit Expedition mechanics.
- **Illustrative**: Sample workout (`Bench Press 100 kg × 8`), step count (`11,420`), readiness (`92/100`), and `STR/END/CON` stats shown in the demo.

## Measured Gate Numbers (`look.py` & `lint.mjs`)
- **G0 (`look.py --expect 34.2 --expect-audio --strict`)**: `PASS` (`34.27s`, `1,028` frames, `1920x1080 @ 30fps`, `h264 + aac`).
- **G2 (no empty frame)**: `PASS` (no run of > 3 flat frames).
- **G3 (end card hold, CTA share)**: `PASS` (`end hold 1.03s` within `0.6–1.4s`; `final shot 1.47s = 4% <= 25%`).
- **G5 (`lint.mjs`)**: `PASS` across all rules (`C1–C7`, `D1`, `P1`, `T1`, `V1–V5`, 0 warnings).
- **Audio (`look.py`)**: `integrated -16.4 LUFS`, `LRA 1.7 LU`, `true peak -1.9 dBFS`, `flags: none`, `cut sync: 5 of 7 cuts within +-80 ms of a sound onset (71%)`.

## Sheet Frame Observations (`film/look-final/sheet.jpg`)
- Frames 1–4: Hook headline rises cleanly, then Bench Press card enters, cursor ticks check emerald, and PR banner + counters roll up.
- Frames 5–8: `"daal bhat"` logs Dal Bhat + Curd Thali, then Barcode card displays Amul Malai Paneer and Custom Offline Barcode & Label Memory.
- Frames 9–12: Step Burn + Protein Target Coach fills `112g -> 118g / 120g`, then Daily Form Readiness rises `87 -> 92/100 · Peak` with Health Connect chips.
- Frames 13–16: Full-screen Summit Panorama climbs `6155m -> 8581m -> 8848m Apex Peak · Mythic League · ★1 Ascension` with HUD chips, ending cleanly on the `openGym` mark.
