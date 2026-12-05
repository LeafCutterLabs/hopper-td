# Hopper TD

A playable **round-based, two-way, three-path tower defense** web game built with vanilla HTML5 Canvas and ES Modules (zero build step, crisp geometric stand-in graphics).

**Play Live:** https://leafcutterlabs.github.io/hopper-td/

## Core Mechanics

- **Solo vs. AI or Live 2-Player WebRTC (`?room=XXXX`):** Play Solo immediately, or tap **`👥`** to generate a shareable room link (e.g. `https://leafcutterlabs.github.io/hopper-td/?room=K7M9`). Both players always play on the left side (Guest view mirrors automatically), program their sequencers in secret, and tap **`▶`** (Ready) to launch waves simultaneously.
- **3×6 Musical Step-Sequencer Hopper:** Program units across 3 color-coded lane tracks (Cyan / Violet / Emerald) × 6 time beats (`0.72s` intervals) by tapping or dragging chips. Each beat plays a harmonic lane-pitched synth note with a sweeping 6-LED playhead.
- **Independent Unit Tiers (`I → IV`) & 5-Level Slot Capacity (`3 → 5 → 7 → 9 → 12`):** Upgrade individual unit types (`▲`, `◆`, `⬡`) or expand your Hopper slot count right from the sequencer bar.
- **On-Map Tower Controls:** Tap any built tower to pop its on-map controls—**`⬆` Up to upgrade** (+combat & `+⚡/s` generator) and **`⬇` Down to sell** (70% refund).
- **Mobile-First Rotation Support:** Portrait mode locks cleanly to your half of the map above the 3×6 sequencer; rotating to landscape expands the full two-sided battlefield edge-to-edge (add to Home Screen on iOS for true full screen).
- **Rock-Paper-Scissors Head-On Clashes:** When opposing units meet on a path, they duel using RPS counter multipliers (**1.55×** counter damage vs **0.70×** resisted):
  - **▲ Striker (`24⚡`)** beats **◆ Breaker**
  - **◆ Breaker (`28⚡`)** beats **⬡ Bulwark** *(plus emits EMP pulses that slow nearby enemy towers)*
  - **⬡ Bulwark (`34⚡`)** beats **▲ Striker**
- **Hopper Tier Upgrades (`Tier I → IV`):** Spend late-game Energy (`T` or header button) to upgrade your Hopper's unit HP, clash damage, speed, and Core damage—giving Eco Turtle and late-game economies a way to crack heavy tower defenses.
- **Mid-Round Tower Boot-Up (`2.0s`):** Towers built during Prep Phase start ready immediately; towers dropped live during Battle Phase take `2.0s` to charge online, creating real tension between proactive planning and reactive mid-round defense.
- **Shared Economy (`⚡ Energy`):**
  - One common currency funds defense towers, tower upgrades, Hopper units, and Hopper Tier upgrades.
  - Earn Energy from **kill bounties**, **round-clear bonuses**, **launching units**, and **upgrading towers** (Lv 2 & Lv 3 towers generate passive `+⚡/s` and boost kill salvage by `+40%` to `+90%`).
- **3 Tower Types:**
  - **Pulse Turret (`44⚡`):** Rapid single-target fire.
  - **Mortar Cannon (`72⚡`):** Explosive splash AoE.
  - **Prism Spire (`70⚡`):** Long-range instant beam with slow + armor pierce.
  - Two deep gold-rimmed fallback pads near your Core cover **two lanes at once**, while midfield pads are lane-dedicated so 3-Path Splits and Lane Rushes truly stretch defenses.

## Controls

| Action | Control |
|---|---|
| Select Tower | `1` Pulse · `2` Mortar · `3` Prism |
| Place / Select Tower (Prep or Battle!) | Click hex pad on your left half |
| Upgrade Selected Tower | `U` or click Upgrade button |
| Upgrade Hopper Tier | `T` or click Tier button in Hopper header |
| Pick Hopper Path (Prep Phase) | `A` North · `S` Center · `D` South (or click midline pills) |
| Load Hopper (Prep Phase) | `Q` Striker · `W` Breaker · `E` Bulwark |
| Unload Slot (Prep Phase) | Click filled slot in Hopper (100% refund) |
| Lock & Start Round | `Space` or click **START ROUND** |
| Close Modal / Deselect | `Esc` |

## Balance Simulation

Run the headless 600-game Monte Carlo playstyle tournament (6 archetypes vs. Normal AI + full round-robin PvP):

```bash
node scripts/balance-sim.mjs
```

## Run Locally

```bash
python -m http.server 8080
```

Then open `http://localhost:8080`.
