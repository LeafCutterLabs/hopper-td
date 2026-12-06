# Hopper TD

A playable **round-based, two-way, three-path tower defense** web game built with vanilla HTML5 Canvas and ES Modules (zero build step, clean flat-vector graphics, PWA-ready).

**Play Live:** https://leafcutterlabs.github.io/hopper-td/

## Core Mechanics

- **Solo vs. AI or Live 2-Player WebRTC (`?room=XXXX`):** Play Solo immediately against the built-in AI, or tap **`👥`** to host or join a zero-backend PeerJS WebRTC room via a shareable link (e.g. `https://leafcutterlabs.github.io/hopper-td/?room=K7M9`) or scannable QR code. Both players always defend the left side (Guest camera mirrors automatically), program their sequencers in secret during Prep, and press **`▶`** (Ready) to launch waves simultaneously.
- **3×8 Musical Step-Sequencer Hopper:** Program units across 3 color-coded lane tracks (`North` Cyan / `Center` Violet / `South` Emerald) × **8 beats** (`0.6s` intervals) by tapping or dragging chips. Drag placed chips to reorder, tap to remove (100% refund during Prep), or clear with **`↺`**. Each beat triggers a lane-pitched Web Audio synth note along a sweeping 8-LED playhead.
- **Independent Unit Tiers (`I → IV`) & Slot Capacity (`3 → 5 → 7 → 9 → 11`):** Upgrade individual unit types (**▲ Striker**, **◆ Breaker**, **⬡ Bulwark**) from Tier `I` to `IV` (`45 / 85 / 135`) for higher HP, clash damage, speed, and Core damage, or expand your Hopper capacity by `+2` slots per level (`40 / 75 / 115 / 160`) right from the sequencer bar.
- **Hopper Wave Synergies:**
  - **Surge Wave** *(4+ units)*: `+16%` speed
  - **Focused Blitz** *(3+ units on one lane)*: `+32%` HP, `+20%` clash, `+16%` speed
  - **RPS Triad** *(all 3 unit types)*: `+14%` clash damage
  - **3-Path Split** *(units on all 3 lanes)*: `+10%` HP, `+6%` speed, `+8%` clash
  - **Formation** *(Bulwark scheduled ahead of Striker/Breaker on the same lane)*: `+18%` HP, `+10%` clash
- **Rock-Paper-Scissors Head-On Clashes:** Opposing units duel on contact using RPS multipliers (**1.55×** counter vs. **0.70×** resisted):
  - **▲ Striker (`22`)** beats **◆ Breaker** *(fast, light armor)*
  - **◆ Breaker (`28`)** beats **⬡ Bulwark** *(emits EMP pulses that disrupt nearby enemy towers)*
  - **⬡ Bulwark (`34`)** beats **▲ Striker** *(heavy armor, high HP, 3 Core damage)*
- **3 Tower Types & On-Map Controls:**
  - **Pulse Turret (`44`, `■`):** Rapid single-target fire.
  - **Mortar Cannon (`72`, `⬣`):** Explosive splash AoE.
  - **Prism Spire (`70`, `▲`):** Long-range instant beam with slow (`36%`) and `92%` armor pierce.
  - Each side has **14 hex pads**: 2 deep gold-rimmed fallback pads near your Core cover two lanes at once, while 12 forward/midfield pads are lane-dedicated.
  - Tap any empty pad on touch/mobile (or with no desktop brush selected) to open the **on-map 3-tower picker**. Tap any built tower to pop its on-map pills: **yellow (`-cost`)** to upgrade (Lv 1 → 3) and **red (`+refund`)** to sell (`70%` refund).
- **Mid-Round Tower Boot-Up (`2.0s`):** Towers built during Prep start online immediately; towers placed live during Battle take `2.0s` to charge up.
- **Shared Economy:** One unified currency (`120` starting, `+3.5/s` base income during Battle) funds towers, tower upgrades, Hopper units, unit tiers, and slot capacity. Earn more from kill bounties, between-round payouts (`+26` plus `4×` tower generator rate), sending units, and upgrading towers (Lv 1–3 towers generate `+1.0` to `+8.0/s` and Lv 2–3 boost kill salvage by `+40%` to `+90%`).
- **Mobile-First Responsive Layouts:**
  - **Desktop:** Full two-sided battlefield above the slim bottom command deck (towers on the left, 3×8 sequencer on the right).
  - **Mobile Portrait:** Map crops cleanly to your half above the 3×8 sequencer, with on-map tower picking and controls.
  - **Mobile Landscape:** Full two-sided battlefield edge-to-edge with a floating **`▶`** play button and collapsible **`☰`** utility menu (supports Add to Home Screen via `manifest.webmanifest`).

## Controls

| Action | Control |
|---|---|
| Select Tower Brush (Desktop) | `1` Pulse · `2` Mortar · `3` Prism |
| Place Tower (Prep or Battle) | Click open hex pad (desktop) or tap pad to open on-map 3-tower picker (mobile/touch) |
| Upgrade / Sell Built Tower | Tap tower for on-map yellow (`-cost`) / red (`+refund`) pills, or press `U` to upgrade selected tower |
| Select Unit Brush | `Q` Striker · `W` Breaker · `E` Bulwark (or tap palette chips) |
| Upgrade Selected Unit Tier (`I → IV`) | `T` or tap the yellow `-cost` button under a unit chip |
| Program / Edit Hopper (Prep) | Tap or drag unit chips onto the 3×8 lane/beat grid; tap a placed chip to remove (100% refund); `↺` clears all |
| Upgrade Hopper Slots (`+2`) | Tap the yellow `-cost` button next to the slot counter |
| Launch Wave / Ready Up | `Space` or **`▶`** |
| Close Modal / Deselect | `Esc` |

## Project Structure

- `index.html`, `styles.css`, `manifest.webmanifest`, `icon.svg` — App shell, responsive flat-vector UI, and PWA metadata
- `src/config.js` — Paths, pads, tower/unit stats, tiers, slot levels, synergies, and difficulty settings
- `src/game.js` — Core `GameEngine` simulation, round state machine, AI opponent, and PvP state sync
- `src/renderer.js` — Flat-vector HTML5 Canvas renderer, camera framing, and guest view mirroring
- `src/main.js` — Input/touch handling, sequencer UI, and PeerJS action dispatch
- `src/net.js` — Zero-backend PeerJS WebRTC room manager and QR code canvas renderer
- `src/audio.js` — Web Audio synthesizer for sequencer beats, harmonic notes, and SFX
- `scripts/balance-sim.mjs` — Headless Monte Carlo balance simulator

## Balance Simulation

Run the headless 900-match Monte Carlo tournament (6 playstyles × 100 games vs. Built-In Normal AI + 300-game side-alternating round-robin PvP):

```bash
node scripts/balance-sim.mjs
```

## Run Locally

```bash
python -m http.server 8080
```

Then open `http://localhost:8080`.
