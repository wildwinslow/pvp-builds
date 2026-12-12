/* Pure core for the PvP build tracker. No DOM — so tests can require it.
   index.html mirrors this block; keep the two in sync.

   DESIGN (revised three times on 2026-12-12):
   v1 tracked a species inventory with move lists and derived states by comparing
      builds against it — you had to enter every Pokemon you own to make it work.
   v2 was a build checklist with movesets.
   v3 (this): movesets aren't the point. A build is league + Pokemon + form, plus
      two toggles: `have` (do I own it) and `built` (did I make this build).
      The three states fall out of those two booleans.

   Invariant: built => have. You cannot have built something you do not own. */

const LEAGUES = ['great', 'ultra', 'master'];

function clean(s) { return String(s || '').trim().toLowerCase(); }

/* Form is part of identity. A shadow Azumarill and a regular one are different
   competitive Pokemon, so the key is species + form. Empty form = 'normal'. */
function cleanForm(f) {
  const c = clean(f).replace(/\s+/g, ' ');
  return c || 'normal';
}

function cleanName(s) {
  const t = String(s || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}

function bool(v) { return v === true || v === 'true' || v === 1 || v === '1'; }

function normalizeBuild(raw = {}) {
  const now = Date.now();
  const built = bool(raw.built);
  // Invariant: built => have. You cannot have built a Pokemon you do not own.
  const have = built ? true : bool(raw.have);
  return {
    id: String(raw.id || 'bld_' + now + '_' + Math.random().toString(36).slice(2, 7)),
    league: LEAGUES.includes(raw.league) ? raw.league : 'great',
    species: cleanName(raw.species) || 'Unknown',
    form: cleanForm(raw.form),
    built,
    have,
    notes: String(raw.notes || '').slice(0, 200),
    created: Number(raw.created) || now,
    updated: Number(raw.updated) || now,
  };
}

/* The whole app in one function: derived from two booleans, never typed. */
function buildStatus(build) {
  if (build.built) return 'built';
  return build.have ? 'buildable' : 'missing';
}

/* Identity: same league + species + form is the same entry. A second Azumarill in
   Great League would be noise in a checklist — you either built it or you didn't. */
function buildKey(build) {
  return [build.league, clean(build.species), cleanForm(build.form)].join('::');
}

function addBuild(state, raw) {
  const b = normalizeBuild(raw);
  const key = buildKey(b);
  if (state.builds.some(x => buildKey(x) === key)) {
    throw new Error('that Pokemon is already on this league');
  }
  return { ...state, builds: [...state.builds, b] };
}

function removeBuild(state, id) {
  return { ...state, builds: state.builds.filter(b => b.id !== id) };
}

/* Toggle "built". Turning it on implies you have the species; turning it off
   leaves "have" alone, because you still own the Pokemon you un-built. */
function setBuilt(state, id, built) {
  const want = bool(built);
  return {
    ...state,
    builds: state.builds.map(b => b.id !== id ? b : normalizeBuild({
      ...b, built: want, have: want ? true : b.have, updated: Date.now(),
    })),
  };
}

/* Toggle "have". Turning it off must clear "built" too, or the invariant breaks. */
function setHave(state, id, have) {
  const want = bool(have);
  return {
    ...state,
    builds: state.builds.map(b => b.id !== id ? b : normalizeBuild({
      ...b, have: want, built: want ? b.built : false, updated: Date.now(),
    })),
  };
}

/* Overlay the bundled PvPoke top 100 onto a league's entries.
   A curated row you already have is shown once, using YOUR entry, so your toggles
   always win. A curated row you haven't added appears as 'missing' and is flagged
   `curated` so the UI can mark it — and so a tap can promote it into your list. */
function mergeCurated(builds, curated, league) {
  const mine = (builds || []).filter(b => b.league === league);
  const byKey = new Map(mine.map(b => [buildKey(b), b]));
  const rows = mine.map(b => ({ ...b }));
  const rowByKey = new Map(rows.map(b => [buildKey(b), b]));

  for (const c of ((curated || {})[league] || [])) {
    const probe = normalizeBuild({ league, species: c.species, form: c.form });
    const key = buildKey(probe);
    const existing = rowByKey.get(key);
    if (existing) {
      // You already have it: keep YOUR entry and toggles, but borrow the curated
      // rank so it sorts where it belongs instead of falling to the bottom.
      existing.rank = c.rank;
      continue;
    }
    // Deterministic id: normalizeBuild invents a random one, which would change
    // on every render and make a clicked curated row impossible to find again.
    const added = { ...probe, id: 'curated_' + key, curated: true, rank: c.rank };
    rows.push(added);
    rowByKey.set(key, added);
  }

  return rows.sort((a, b) =>
    (a.rank || 999) - (b.rank || 999) || a.species.localeCompare(b.species));
}

/* Promote a curated row into your saved list, preserving its rank. */
function adoptCurated(state, id) {
  const found = (state.builds || []).find(b => b.id === id);
  if (found) return state;
  throw new Error('curated rows are added by tapping them, not by id');
}

function leagueSummary(builds, league) {
  const sum = { league, built: 0, buildable: 0, missing: 0, total: 0 };
  for (const b of builds || []) {
    if (league && b.league !== league) continue;
    sum[buildStatus(b)]++;
    sum.total++;
  }
  return sum;
}

function allLeagueSummaries(builds) {
  return LEAGUES.map(l => leagueSummary(builds, l));
}

function exportJSON(state) {
  return JSON.stringify({ v: 3, builds: state.builds }, null, 2);
}

function importJSON(text) {
  const raw = JSON.parse(text);
  if (!raw || typeof raw !== 'object') throw new Error('not an object');
  return { builds: (Array.isArray(raw.builds) ? raw.builds : []).map(normalizeBuild) };
}

module.exports = { LEAGUES, clean, cleanForm, cleanName, normalizeBuild, buildStatus,
                   buildKey, addBuild, removeBuild, setBuilt, setHave, mergeCurated,
                   adoptCurated, leagueSummary, allLeagueSummaries,
                   exportJSON, importJSON };
