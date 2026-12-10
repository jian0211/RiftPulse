# RiftPulse Design System — Editorial Lime & Ink

> **Design Compass**: Light Bento Control Tower (`#F2F4F0` / `#FFFFFF`) × Electric Lime & Deep Forest (`#84CC16` / `#4D7C0F`) × Deep Forest Ink Anchor (`#132118`) × Real Summoner's Rift Pan & Zoom Storytelling.

---

## 1. Design Principles

1. **Escape Generic Gaming Dark UI**: Replace the conventional dark navy/gold esports dashboard with a crisp, daylight-grade analytical workspace inspired by modern AI Control Towers and editorial fintech dashboards.
2. **80/20 Light-to-Dark Contrast Anchoring**: Keep 80% of the canvas bright, airy, and readable (`#F2F4F0` canvas + `#FFFFFF` `24px` bento cards), and reserve **Deep Forest Ink (`#132118`)** for 1–2 focal anchors per view (AI Coach 5-minute briefing, real Summoner's Rift optical viewport bezel, Team Win Probability hub).
3. **Single Signature Hue**: Use green/lime (`#84CC16`, `#4D7C0F`, `#ECFCCB`) as the unmistakable brand and positive signal hue. Restrict warning (`#CA8A04`) and danger (`#E11D48`) strictly to diagnostic status signals.
4. **Role-Split UX Grammar**:
   - **Operational Views** (`Overview`, `Replay`, `Individual`, `Trends`, `Roster`): Tactile Bento Cards, custom micro-charts (hatched bars, rings, sparklines), and Control Tower spatial layouts.
   - **Explanatory Views** (`Analysis Principles`, `Match Storytelling`): Micro-grid backdrops, monospace HUD index tags (`01 / EARLY`), SVG Animated Beams, and interactive explorable controls.
5. **True-Coordinate Real Map Storytelling**: Render official Riot Data Dragon Summoner's Rift (`map11.png`) inside a Deep Forest Ink optical viewport with 1:1 Riot Match-V5 coordinate mapping and smooth Pan & Zoom camera focus synced to timeline/scroll milestones.

---

## 2. Color Tokens (`src/index.css`)

| Token | Value | Usage |
|---|---|---|
| `--rp-bg` | `#F2F4F0` | Global app canvas background |
| `--rp-surface` | `#FFFFFF` | Primary bento cards, sidebar, chart containers |
| `--rp-surface-frosted` | `rgba(255, 255, 255, 0.90)` | Floating HUD cards over map/canvas |
| `--rp-surface-subtle` | `#F7F8F5` | Nested boxes, tab tracks, subtle list rows |
| `--rp-border` | `#E1E5DC` | Default 1px structural border |
| `--rp-border-strong` | `#C8D0BF` | Hover, active secondary border |
| `--rp-text` | `#121A14` | Primary headings, KPI numbers, body copy |
| `--rp-text-muted` | `#5A665C` | Secondary labels, captions, axis labels |
| `--rp-accent-bright` | `#84CC16` | Electric lime beams, dark-anchor CTAs, rings |
| `--rp-accent` | `#4D7C0F` | Deep forest green text/icons on light surfaces |
| `--rp-accent-soft` | `#ECFCCB` | PASS badges, soft active pills, highlight tints |
| `--rp-anchor-bg` | `#132118` | High-contrast dark anchor cards & map bezel |
| `--rp-anchor-surface` | `#1B2F22` | Sub-cards inside dark anchors |
| `--rp-anchor-border` | `#2A4534` | 1px dividers inside dark anchors |
| `--rp-anchor-text` | `#F7FAF7` | Primary text inside dark anchors |
| `--rp-anchor-muted` | `#A3B8A9` | Secondary text inside dark anchors |
| `--rp-warn` / `--rp-warn-soft` | `#CA8A04` / `#FEF9C3` | Warning / partial pillar pass |
| `--rp-danger` / `--rp-danger-soft` | `#E11D48` / `#FFE4E6` | Fail / pre-objective death / loss badge |

---

## 3. Typography & Geometry

- **Display**: `Plus Jakarta Sans`, `Noto Sans KR` — bold, tight tracking (`tracking-tight`).
- **Body**: `Noto Sans KR`, `Plus Jakarta Sans` — crisp Korean readability.
- **Telemetry / Numbers**: `JetBrains Mono` with `font-variant-numeric: tabular-nums` (`.tabular-nums`).
- **Corner Radius**:
  - Primary Bento Cards / Dark Anchors: `24px` (`rounded-3xl`)
  - Nested Cards / Buttons: `14px`–`16px` (`rounded-2xl` / `rounded-xl`)
  - Filter Pills / Status Badges / Segmented Controls: `9999px` (`rounded-full`)
- **Utility Classes** (`src/index.css`):
  - `.rp-card`, `.rp-card-subtle`, `.rp-frosted`, `.rp-anchor`, `.rp-anchor-sub`
  - `.rp-hatch-bar` (diagonal lime hatch pattern)
  - `.rp-microgrid` (24px subtle blueprint grid)
  - `.rp-beam`, `.rp-beam-fast`, `.rp-beam-slow` (SVG animated flow paths)
