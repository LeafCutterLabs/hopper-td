<div align="center">

# HOPPER TD

**A round-based, two-way, three-path tower defense & musical step-sequencer duel.**  
Built with vanilla HTML5 Canvas & ES Modules — zero build step, flat-vector graphics, Solo vs. AI or Live 2-Player WebRTC.

### [▶ Play Live on GitHub Pages](https://leafcutterlabs.github.io/hopper-td/)

[How It Plays](#how-a-round-plays) · [Units & RPS](#units--rock-paper-scissors) · [Towers](#tower-arsenal--on-map-controls) · [3×8 Sequencer](#the-38-musical-step-sequencer) · [Deep Dive](#deep-dive-reference)

</div>

<p align="center">
  <img src="docs/assets/hero-battlefield.svg" alt="Hopper TD Battlefield Overview" width="100%" />
</p>

## How a Round Plays

Both sides defend a **20 HP Hex Core** at opposite ends of 3 **procedurally generated, mirrored hex lanes** (**North**, **Center**, **South**—fresh every match, synced across Host & Guest in 2P) using one shared gold economy for **both offense and defense**:

| 1. Prep & Program | 2. Clash & React | 3. Upgrade & Scale |
|---|---|---|
| Build towers on **any open hex tile** on your half (**instant** during Prep) and secretly program your **3×8 Step-Sequencer** wave. | Press **`▶`** (or `Space`) to launch both armies at once. Units duel head-on with **RPS multipliers** while you build or upgrade towers live (`2.0s` mid-round boot-up). | Collect kill bounties and between-round generator payouts (`+26` + `4×` tower income). Invest in **Lv 2–3 towers**, **Unit Tiers I–IV**, or **+2 Hopper slots**. |

---

## Units & Rock-Paper-Scissors

When opposing units meet on the same lane, they clash using a clean **1.55× counter / 0.70× resisted** triangle. Every unit launched also increases your passive income and can be upgraded independently from **Tier I → IV**.

<p align="center">
  <img src="docs/assets/rps-units.svg" alt="Hopper TD Units and Rock-Paper-Scissors Counter Triangle" width="100%" />
</p>

- **▲ Striker (`22`):** Fastest unit on the map—shreds **Breakers** in head-on clashes and slips past slow Mortar shells.
- **◆ Breaker (`28`):** Tears through **Bulwarks** and fires an **EMP pulse every `2.5s`** (`88px` radius, `1.35s` disrupt) that stalls enemy towers guarding a chokepoint.
- **⬡ Bulwark (`34`):** Heavy `26%`-armor frontline tank that crushes **Strikers**, soaks tower fire for trailing units (*Formation* synergy), and hits the enemy Core for **`3 HP`**.

---

## Tower Arsenal & On-Map Controls

Defend your left half across a full **hexagonal tile board**—build on **any non-path hex** on your side for maximum layout variation, including cross-lane pockets between paths. Upgraded towers (**Lv 2–3**) also act as your economic engine, generating passive gold and `+40%` to `+90%` kill salvage.

<p align="center">
  <img src="docs/assets/towers-arsenal.svg" alt="Hopper TD Tower Arsenal and On-Map Controls" width="100%" />
</p>

- **■ Pulse Turret (`44`):** High fire-rate single-target workhorse—ideal early defense and reliable against fast Strikers.
- **⬣ Mortar Cannon (`72`):** Heavy `48px` splash AoE with `12%` armor pierce—punishes clumped waves and *Focused Blitz* pushes.
- **▲ Prism Spire (`70`):** Longest range (`146px`), instant beam, **`36%` slow (`2.0s`)**, and **`92%` armor pierce**—built to melt armored Bulwarks and anchor dual-lane fallback pads.

---

## The 3×8 Musical Step-Sequencer

Instead of spamming a single send button, you compose waves like a drum machine across **3 lane rows × 8 time beats** (`0.6s` per step). Each unit triggers a harmonic lane-pitched synth note as the 8-LED playhead sweeps across the bar—and smart patterns unlock **automatic Wave Synergies**.

<p align="center">
  <img src="docs/assets/sequencer-hopper.svg" alt="Hopper TD 3x8 Musical Step-Sequencer" width="100%" />
</p>

---

## Deep Dive Reference

Expand any section below for exact upgrade tables, synergies, controls, 2-player WebRTC details, or local development & balance simulation commands.

<details>
<summary><strong>📈 Economy, Tower Levels &amp; Unit Tier Scaling</strong></summary>

<br />

### Shared Economy
- **Starting Gold:** `120` · **Base Battle Income:** `+3.5/s`
- **Between-Round Payout:** `+26` plus **`4×`** your total tower generator rate
- **Tower Salvage:** Lv 2 & Lv 3 towers boost kill bounties by **`+40%` to `+90%`**
- **Mid-Round Build Delay:** Prep towers start ready immediately; Battle towers take **`2.0s`** to boot online

### Tower Upgrade Scaling (Lv 1 → Lv 3)

| Tower | Base Cost | Lv 2 Cost | Lv 3 Cost | Damage Mult | Rate Mult | Range Bonus | Passive Gen (`/s`) | Kill Salvage Bonus |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **■ Pulse Turret** | `44` | `48` | `84` | `1.0× → 1.38× → 1.76×` | `1.0× → 1.14× → 1.26×` | `+0 / +10 / +18` | `1.0 → 3.7 → 6.6` | `+0% / +40% / +80%` |
| **⬣ Mortar Cannon** | `72` | `60` | `100` | `1.0× → 1.40× → 1.78×` | `1.0× → 1.14× → 1.26×` | `+0 / +12 / +20` | `1.2 → 3.9 → 7.4` | `+0% / +40% / +80%` |
| **▲ Prism Spire** | `70` | `64` | `106` | `1.0× → 1.38× → 1.76×` | `1.0× → 1.14× → 1.26×` | `+0 / +14 / +24` | `1.4 → 4.3 → 8.0` | `+0% / +45% / +90%` |

### Independent Unit Tiers (I → IV)

| Tier | Upgrade Cost | HP Mult | Clash Dmg Mult | Speed Mult | Bonus Core Dmg |
|---|---:|---:|---:|---:|---:|
| **Tier I** | — | `1.00×` | `1.00×` | `1.00×` | `+0` |
| **Tier II** | `45` | `1.45×` | `1.36×` | `1.08×` | `+0` |
| **Tier III** | `85` | `2.05×` | `1.82×` | `1.16×` | `+1` |
| **Tier IV** | `135` | `2.80×` | `2.35×` | `1.24×` | `+2` |

### Hopper Slot Capacity (Lv 1 → Lv 5)

| Level | Max Units / Wave | Upgrade Cost |
|---|---:|---:|
| **Lv 1** | `3` | — |
| **Lv 2** | `5` | `40` |
| **Lv 3** | `7` | `75` |
| **Lv 4** | `9` | `115` |
| **Lv 5** | `11` | `160` |

</details>

<details>
<summary><strong>⚡ All 5 Hopper Wave Synergies</strong></summary>

<br />

Stack multiple synergies in a single 8-beat wave—bonuses apply automatically when your Hopper launches:

| Synergy | Trigger Condition | Bonus |
|---|---|---|
| **Surge Wave** | Load `4+` units in one wave | `+16%` Speed |
| **Focused Blitz** | Commit `3+` units to the **same lane** | `+32%` HP · `+20%` Clash · `+16%` Speed |
| **RPS Triad** | Include all 3 unit types (`▲` + `◆` + `⬡`) | `+14%` Clash Damage |
| **3-Path Split** | Send units on all 3 lanes (`N` + `C` + `S`) | `+10%` HP · `+6%` Speed · `+8%` Clash |
| **Formation** | Schedule a **⬡ Bulwark** on an earlier beat than a **▲ Striker** or **◆ Breaker** on the same lane | `+18%` HP · `+10%` Clash |

</details>

<details>
<summary><strong>⌨️ Controls &amp; Keyboard Shortcuts</strong></summary>

<br />

| Action | Control |
|---|---|
| Select Tower Brush (Desktop) | `1` Pulse · `2` Mortar · `3` Prism |
| Place Tower (Prep or Battle) | Click open hex pad (desktop) or tap pad to open the **on-map 3-tower picker** (mobile/touch) |
| Upgrade / Sell Built Tower | Tap tower for on-map **yellow (`-cost`)** / **red (`+refund`)** pills, or press `U` to upgrade selected tower |
| Select Unit Brush | `Q` Striker · `W` Breaker · `E` Bulwark (or tap palette chips) |
| Upgrade Selected Unit Tier (`I → IV`) | `T` or tap the yellow `-cost` button under a unit chip |
| Program / Edit Hopper (Prep) | Tap or drag chips onto the 3×8 grid · tap a placed chip to remove (`100%` refund) · `↺` clears all |
| Upgrade Hopper Slots (`+2`) | Tap the yellow `-cost` button next to the slot counter |
| Launch Wave / Ready Up | `Space` or **`▶`** |
| Close Modal / Deselect | `Esc` |

</details>

<details>
<summary><strong>👥 Live 2-Player WebRTC (?room=XXXX) &amp; Mobile Layouts</strong></summary>

<br />

- **Zero-Backend 2-Player Rooms:** Tap **`👥`** in the top-right dock to host a PeerJS WebRTC room. Share the `?room=XXXX` URL or have your opponent scan the built-in high-contrast **QR code** right off your screen.
- **Mirrored Guest Camera:** Both Host and Guest always play from the **left side** (`renderer.mirrorX` flips the Guest's battlefield transparently while keeping all text and pills upright).
- **Secret Prep & Simultaneous Launch:** Both players program their sequencers privately; once both press **`▶`** (Ready), the round launches in sync.
- **Responsive Mobile & PWA Support:**
  - **Portrait Mode:** Crops cleanly to your half of the map above the 3×8 sequencer with the on-map 3-tower pad picker.
  - **Landscape Mode:** Full two-sided battlefield edge-to-edge with a floating **`▶`** play button and collapsible **`☰`** utility menu (add to Home Screen on iOS/Android via `manifest.webmanifest` for fullscreen play).

</details>

<details>
<summary><strong>🧪 Headless 900-Match Balance Simulator, Project Structure &amp; Local Dev</strong></summary>

<br />

### Run Locally

```bash
python -m http.server 8080
```

Then open `http://localhost:8080`.

### Balance Simulation (900 Matches)

Run the headless Monte Carlo tournament (6 playstyles — *Early Rush*, *Eco Turtle*, *Balanced*, *3-Path Split*, *Heavy Siege*, *Reactive Counter* — × 100 games vs. Built-In Normal AI + 300-game side-alternating round-robin PvP):

```bash
node scripts/balance-sim.mjs
```

### Project Structure

| File | Responsibility |
|---|---|
| `index.html`, `styles.css`, `manifest.webmanifest`, `icon.svg` | App shell, flat-vector responsive UI, and PWA metadata |
| `src/config.js` | Paths, pads, tower/unit stats, tiers, slot levels, synergies, and difficulty settings |
| `src/game.js` | Core `GameEngine` simulation, round state machine, AI opponent, and PvP state sync |
| `src/renderer.js` | Flat-vector HTML5 Canvas renderer, camera framing, and guest view mirroring |
| `src/main.js` | Unified pointer/touch handling, sequencer UI, and PeerJS action dispatch |
| `src/net.js` | Zero-backend PeerJS WebRTC room manager and QR code canvas renderer |
| `src/audio.js` | Web Audio synthesizer for sequencer beats, harmonic notes, and SFX |
| `scripts/balance-sim.mjs` | Headless 900-match Monte Carlo balance simulator |

</details>
