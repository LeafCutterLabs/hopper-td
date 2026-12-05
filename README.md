# Hopper TD

A playable **round-based, two-way, three-path tower defense** web game built with vanilla HTML5 Canvas and ES Modules (zero build step, crisp geometric stand-in graphics).

**Play Live:** https://leafcutterlabs.github.io/hopper-td/

## Core Mechanics

- **Connected 3-Path Battlefield:** Units originate directly from **Your Core (Left)** and march along **North (P1)**, **Center (P2)**, or **South (P3)** toward the **AI Core (Right)**—while the AI's units march from its Core along the exact same three paths in the opposite direction.
- **Round-Based Flow (Prep → Battle):**
  - **Prep Phase (15s or Start Early):** Load up to 6 units into your **Round Hopper**, assigning each to **North**, **Center**, or **South** (or click the midline path pills directly).
  - **Battle Phase (Hopper Locked!):** Both Hoppers lock for the round and deploy units out of each Core. You cannot add more units mid-round, **but you can actively build, upgrade, and sell towers during the round** to reinforce any weak lane!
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
