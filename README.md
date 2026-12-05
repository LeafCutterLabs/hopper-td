# Hopper TD

A playable **two-way, three-path tower defense** web prototype built with vanilla HTML5 Canvas and ES Modules (zero build step, crisp geometric stand-in graphics).

## Core Mechanics

- **Two-Way Mirrored Boards:** Defend your Core on the left while scouting and attacking the AI Opponent's mirrored 3-path board on the right.
- **Three Tactical Paths:**
  - **Path 1 (Top):** Balanced winding route.
  - **Path 2 (Mid):** Shortest, fastest direct assault lane.
  - **Path 3 (Bot):** Longest looping route.
  - Gold-rimmed hex pads between lanes cover **two paths at once**.
- **Shared Economy (`⚡ Energy`):**
  - Spend Energy on both **defense towers** and **offensive hopper units**.
  - Earn Energy from **kill bounties**, **passive base income**, **launching units**, and **upgrading towers** (Lv 2 & Lv 3 towers act as Energy generators and boost kill salvage by +25% to +60%).
- **Launch Hopper (6-Slot Wave Queue):**
  - Load units onto specific target lanes (`P1`, `P2`, `P3`) and launch manually (`Space`) or on the 12-second auto-release timer.
  - Trigger **Hopper Synergies** by combining units in one wave:
    - *Surge Rush* (4+ units): +16% wave speed
    - *Vanguard* (Juggernaut leading Scouts/Troopers): +18% wave HP
    - *3-Lane Split* (Units across all 3 paths): +10% speed & +10% HP
    - *EMP Blitz* (Disruptor + 2 Scouts): +12% speed
- **3 Tower Types:**
  - **Pulse Turret** (Square): Rapid single-target fire.
  - **Mortar Cannon** (Octagon): Explosive splash AoE against surges.
  - **Prism Spire** (Triangle): Long-range instant beam with slow + armor pierce.
- **4 Attack Units:**
  - **Scout** (Triangle): Cheap, fast swarm unit.
  - **Trooper** (Circle): Balanced frontline pressure.
  - **Disruptor** (Diamond): Emits EMP pulses that slow nearby defending towers.
  - **Juggernaut** (Hexagon): Heavily armored tank that soaks fire for trailing units.

## Controls

| Action | Control |
|---|---|
| Select Tower | `1` Pulse · `2` Mortar · `3` Prism |
| Place / Select Tower | Click hex pad on your board |
| Upgrade Selected Tower | `U` or click Upgrade button |
| Target Attack Path | `A` Path 1 · `S` Path 2 · `D` Path 3 (or click central conduit tubes) |
| Load Hopper | `Q` Scout · `W` Trooper · `E` Disruptor · `R` Juggernaut |
| Unload Slot | Click filled slot in Hopper (100% refund) |
| Launch Hopper | `Space` or click **LAUNCH** |

## Run Locally

Serve the directory with any static HTTP server (ES modules require HTTP rather than `file://`):

```bash
python -m http.server 8080
```

Then open `http://localhost:8080`.
