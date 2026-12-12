# PvP Build Tracker — Spec v3

**What:** a checklist of the PvP Pokémon you care about, per league. Two toggles each:
do I **have** it, did I **build** it. Three columns fall out.

**Why:** "what can I field in Great League right now, and what's one TM away?"

## Design history (read this before changing anything)

- **v1** tracked a species inventory with move lists, deriving states by comparing builds
  against it. Rejected: you had to enter *every Pokémon you own* to make it work.
- **v2** was a build checklist with movesets. Rejected: movesets aren't the goal.
- **v3 (this)** — a build is **league + Pokémon + form**, plus two booleans. Nothing else.
  Data entry scales with the builds you care about, not your whole collection.

**Out of scope on purpose:** movesets, candy, XL, stardust, IVs, levels, multi-account.

## The three states (derived, never typed)

| State | Rule |
|---|---|
| ✅ **built** | `built` is on |
| 🔨 **buildable** | `have` on, `built` off |
| ❌ **missing** | both off |

**Invariant: `built` ⇒ `have`.** You cannot have built something you don't own. Two
consequences, both enforced in code and tested:

- Turning **BUILT** on switches **HAVE** on automatically
- Turning **HAVE** off clears **BUILT**

Un-building does *not* clear ownership — you still own the Pokémon you un-built.

## Identity

`league + species + form`. Form matters: a shadow Azumarill is a different competitive
Pokémon from a regular one. Empty form means `normal`, so the common case is one word.
Same species in two leagues = two entries. Same species + form twice in one league = rejected.

## Data shape (`localStorage["pvp.builds.v3"]`)

```js
{ builds: [ { id, league, species, form, built, have, notes, created, updated } ] }
```

## Pure functions (tested without a browser)

`normalizeBuild`, `buildStatus`, `buildKey`, `addBuild`, `removeBuild`, `setBuilt`,
`setHave`, `leagueSummary`, `allLeagueSummaries`, `exportJSON`, `importJSON`.

## The curated PvPoke list

`tools/build_curated.py` fetches PvPoke's live rankings and writes `curated.json` —
the top 100 per league, deduplicated by species+form, ~15 KB, inlined into
`index.html` as `CURATED`.

**To refresh the meta:** run `python3 tools/build_curated.py`, inject the new blob
(see the injection step in the deploy notes), run the tests, push. The app shows a
**My list / PvPoke top 100** toggle; in top-100 mode a tap on any switch adopts that
row into your saved list and applies the switch in one go.

Curated rows you already have are never duplicated — your entry and its toggles win,
and it borrows the curated rank so it sorts where it belongs.

## Milestones

- **M0** ✅ bench open: repo, spec, tested core, empty shell
- **M1** ✅ the board: three columns per league, derived
- **M2** ✅ add a Pokémon + toggle have/built
- **M3** export/import backup
- **M4** notes per entry, if wanted

## Rules for contributors (including future Rook)

- Single-file app. All HTML/CSS/JS in `index.html`. No build step, no runtime deps.
- `tests/core.js` is the tested source of truth; `index.html` mirrors it. Keep in sync.
- Every change ships with tests. `npm test` green or it doesn't land.
- Never put real account data in the repo. Tests use fake Pokémon.
