# ⚔️ PvP Build Tracker

Track which Pokémon GO PvP builds you **have**, which you **could build** but haven't,
and which you're **missing** — per league.

**Live:** [wildwinslow.github.io/pvp-builds](https://wildwinslow.github.io/pvp-builds/)

**Status: M0 — bench open.** Core logic is written and tested; the app shell is empty.

## Why

The game shows you your Pokémon. It doesn't tell you which builds are ready. This
answers: *what can I field in Great League right now, and what's one TM away?*

## How it works

Two lists in, three states out — **you never type a state**:

- ✅ **built** — you own the species *and* every move the build needs
- 🔨 **buildable** — you own the species, but a move doesn't match
- ❌ **missing** — you don't own the species

**Forms are part of identity.** A shadow Azumarill and a regular one are different
competitive Pokémon, so owning one never satisfies a build of the other. Same for
Alolan vs Kanto Ninetales. Leave the form blank for normal.

**Not tracked on purpose:** candy, XL, stardust, IVs, levels. "Missing" means *do I
have this Pokémon at all*, not *can I afford it*.

## Run it

```bash
npm test        # core logic, no browser, no dependencies
```

Then open `index.html`. No build step, no server, no accounts.

## How it's built

- **Single-file app.** All HTML/CSS/JS in `index.html`.
- **Local-first.** Data lives in `localStorage` (`pvp.builds.v1`).
- **Pure core, tested.** All logic in `tests/core.js`, 49 assertions, no browser needed.
  `index.html` mirrors the same code.

See [SPEC.md](SPEC.md) for the data shape and milestone plan.

## Milestones

| # | What | Who |
|---|---|---|
| M0 | repo, spec, tested core, empty shell | ✅ done |
| M1 | add an owned Pokémon (species, form, moves) | Winslow |
| M2 | add a build (league, species, form, moves) | Winslow |
| M3 | the board — three columns per league | Winslow |
| M4 | export/import backup | Winslow |

## Provenance

Started on a flight to Manila, December 2026, by Winslow and Rook. Same shape as
[The Numismatist's Archive](https://github.com/wildwinslow/archive),
[GBL Tracker](https://github.com/wildwinslow/gbl-tracker) and
[Places I've Been](https://github.com/wildwinslow/travel-map) — single file,
local-first, no server. Fourth time, same pattern.
