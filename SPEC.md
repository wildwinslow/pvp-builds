# PvP Build Tracker — Spec v0.1

**What:** track which Pokémon GO PvP builds you have, which you *could* build but
haven't, and which you're missing — per league.

**Why:** the game shows you your Pokémon. It doesn't tell you which builds are ready.
This answers "what can I actually field in Great League right now, and what's a
one-TM fix away."

## The core idea

Two lists in, three states out. You never type a state — the app derives it.

- **owned** — species + the moves you actually have on it
- **builds** — species + moves, one per league

| State | Rule |
|---|---|
| ✅ **built** | you own the species **and** every move the build needs |
| 🔨 **buildable** | you own the species, but at least one move doesn't match |
| ❌ **missing** | you don't own the species at all |

**Out of scope on purpose (decided 2026-12-12):** candy, XL, stardust, IVs, levels.
"Missing" means *do I have this Pokémon at all*. Not a resource tracker.

### Forms are part of identity (added 2026-12-12)

A **shadow** Azumarill and a regular one are different competitive Pokémon — different
stats, different matchups. Same for Alolan vs Kanto Ninetales, Therian vs Incarnate
Tornadus. So the match key is **species + form**, never species alone.

- Empty form means `normal`, so the common case stays one word to type
- Owning a normal Azumarill does **not** satisfy a shadow build (and vice versa)
- Form matching ignores case and padding — you'll type these on a phone

**Scope note:** single account (main). No multi-account tagging.

## Data shape (`localStorage["pvp.builds.v1"]`)

```js
{
  owned:  [ { id, species, form, moves: [ "bubble", "play rough", "ice beam" ], created, updated } ],
  builds: [ { id, league, species, form, fast, charge1, charge2, notes, created, updated } ]
}
```

`charge2` is optional — some builds are fast + one charge move. Moves are compared
case-insensitively with whitespace trimmed, because you'll type them off a phone.

## Pure functions (testable without a browser)

| fn | does |
|---|---|
| `normalizeOwned(raw)` | validate/clamp an owned entry |
| `normalizeBuild(raw)` | validate/clamp a build, whitelist the league |
| `cleanForm(f)` | normalise a form, defaulting to `normal` |
| `findOwned(species, form, owned)` | lookup by species **and** form |
| `buildStatus(build, owned)` | `'built' \| 'buildable' \| 'missing'` |
| `buildNeeds(build, owned)` | the moves this build is still missing |
| `leagueSummary(builds, owned, league)` | counts of each state for one league |
| `allLeagueSummaries(builds, owned)` | the same for every league |
| `exportJSON(state)` / `importJSON(text)` | backup round-trip |

## Milestones

- **M0 — bench open** ✅: repo, spec, tested core, empty shell.
- **M1 — add an owned Pokémon.** ✅ Species, optional form, comma-separated moves.
  Same species + same form **merges** moves rather than duplicating the entry — one
  Pokémon has one moveset, so a second entry would be a lie.
- **M2 — add a build.** League + species + moves. *Winslow writes this.*
- **M3 — the board.** Three columns per league: built / buildable / missing.
  *Winslow writes this.*
- **M4 — export/import.** Backup buttons.

## Rules for contributors (including future Rook)

- Single-file app. All HTML/CSS/JS in `index.html`. No build step, no runtime deps.
- Pure functions live in `tests/core.js` and are exported; `index.html` mirrors them.
  Keep the two in sync.
- Every milestone ships with tests. `npm test` green or it doesn't land.
- Never put real account data in the repo. Tests use fake Pokémon.
