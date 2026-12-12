# ⚔️ PvP Build Tracker

A checklist of the PvP Pokémon you care about, per league. Two toggles each — do I
**have** it, did I **build** it — and three columns fall out.

**Live:** [wildwinslow.github.io/pvp-builds](https://wildwinslow.github.io/pvp-builds/)

## How it works

Add a Pokémon to a league, then tap the switches:

| Switches | Column |
|---|---|
| **BUILT** on | ✅ built |
| **HAVE** on, BUILT off | 🔨 buildable |
| both off | ❌ missing |

**You never sort anything.** The columns are derived from the two switches.

Two rules keep it honest:

- Turning **BUILT** on switches **HAVE** on too — you can't have built something you don't own
- Turning **HAVE** off clears **BUILT**

Un-building keeps ownership. You still own the Pokémon.

## What's deliberately not tracked

Movesets, candy, XL, stardust, IVs, levels, other accounts. The point is *do I have
this and did I build it* — nothing else. Every extra field is a reason to stop using it.

**Form is part of identity.** A shadow Azumarill is a different competitive Pokémon
from a regular one. Leave the form blank for normal.

## Run it

```bash
npm test        # 59 assertions, no browser, no dependencies
```

Then open `index.html`. No build step, no server, no accounts.

## How it's built

- **Single-file app.** All HTML/CSS/JS in `index.html`.
- **Local-first.** Data lives in `localStorage` (`pvp.builds.v3`).
- **Pure core, tested.** All logic in `tests/core.js`; `index.html` mirrors it.

See [SPEC.md](SPEC.md) for the design history — including the two versions this
replaced and why they were wrong.

## Provenance

Started on a flight to Manila, December 2026, by Winslow and Rook. Same shape as
[The Numismatist's Archive](https://github.com/wildwinslow/archive),
[GBL Tracker](https://github.com/wildwinslow/gbl-tracker) and
[Places I've Been](https://github.com/wildwinslow/travel-map) — single file,
local-first, no server. Fourth time, same pattern.
