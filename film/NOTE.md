# openGym Promo Film — Delivery Notes

## Idea & Why
- **Idea**: UI documentary + live Summit world climax locked to a 150 BPM (12 frames/beat) Heavenly Jumpstyle / Phonk track. Every rep, Indian meal, and step visibly drives the climber up `8,848m` Apex Peak.
- **Why**: Only `openGym` connects a ticked `100 kg × 8` Bench Press set, `"daal bhat"` macro logging, and `11,420` steps into an `8,848m` mountain expedition.

## Beats & What Each Buys
1. **Hook (0.00–3.20s / 0–96f)**: `"Your lifts actually climb 8,848m."` — establishes the core mechanic immediately over a rising obsidian ridge.
2. **Proof 1 (3.20–8.00s / 96–240f)**: Cursor clicks Bench Press `100 kg × 8 · Set 4`, turning the row emerald and triggering `New PR · Bench Press` with rolling `+185 XP`, `+120m climbed`, and `+45 coins`.
3. **Proof 2 (8.00–12.00s / 240–360f)**: `"daal bhat"` types into the app search bar → `Dal Bhat + Curd Thali` logs → Protein bar fills `98g -> 118g / 120g` beside `11,420 steps · 486 kcal burned`.
4. **Hero Climax (12.00–15.60s / 360–468f)**: Full-frame animated `<canvas>` Summit Panorama with twinkling stars, emerald/cyan Aurora Borealis, snow cap, campfires, and climber surging `3,500m -> 8,848m Apex Peak · Mythic League`.
5. **Resolve (15.60–17.07s / 468–512f)**: Hard cut to `openGym` mark + wordmark (`snapSettle` + `1.00s` resolved hold).

## Real vs Illustrative
- **Real**: `openGym` dark OLED palette (`#0B0D10`, `#15181E`, `#22C55E`, `#38BDF8`, `#FACC15`), `Inter` typography, `150+` Indian dishes (`Dal Bhat + Curd Thali`), `8,848m` Summit Expedition & Athlete Rank mechanics.
- **Illustrative**: Sample workout (`Bench Press 100 kg × 8`), step count (`11,420 steps`), and XP/coin gains shown in the demo flow.

## Measured Gate Numbers (`look.py` & `lint.mjs`)
- **G0 (`look.py --expect 17.0 --expect-audio --strict`)**: `PASS` (`17.07s`, `512` frames, `1920x1080 @ 30fps`, `h264 + aac`).
- **G2 (no empty frame)**: `PASS` (no run of > 3 flat frames).
- **G3 (end card hold, CTA share)**: `PASS` (`end hold 1.00s` within `0.6–1.4s`; `final shot 1.47s = 9% <= 25%`).
- **G5 (`lint.mjs`)**: `PASS` across all rules (`C1–C7`, `D1`, `P1`, `T1`, `V1–V5`, 0 warnings).
- **Audio (`look.py`)**: `integrated -15.0 LUFS`, `LRA 1.5 LU`, `true peak -1.4 dBFS`, `flags: none`, `cut sync: 3 of 4 cuts within +-80 ms of a sound onset (75%)`.

## Sheet Frame Observations (`film/look-final/sheet.jpg`)
- Frames 1–3: Hook text rises cleanly and `8,848m.` lands in cyan above the ridge.
- Frames 4–7: Bench Press card enters magnified; cursor ticks check button emerald; PR banner and counters update cleanly.
- Frames 8–11: `"daal"` -> `"daal bhat"` types into input; Dal Bhat card logs; protein bar fills beside step burn.
- Frames 12–14: Full-screen Summit Panorama with Aurora, stars, campfires, and climber advancing `6743m -> 8492m -> 8848m`.
- Frames 15–16: `openGym` mark + wordmark centered cleanly on obsidian stage.

## What Could Still Improve
- Add real Android screen-capture B-roll or a Three.js 3D phone rig (`M.hero3d`) for even richer depth in Beats 2–3.
