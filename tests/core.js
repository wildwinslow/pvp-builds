/* Pure core for the PvP build tracker. No DOM — so tests can require it.
   index.html mirrors this block; keep the two in sync. */

const LEAGUES = ['great', 'ultra', 'master'];

function clean(s) { return String(s || '').trim().toLowerCase(); }

/* Form is part of identity. A shadow Azumarill and a regular one are different
   competitive Pokemon (different stats, different matchups) - as are Alolan vs
   Kanto Ninetales and Therian vs Incarnate Tornadus. So the key is species + form,
   never species alone. Empty form means 'normal', so the common case stays one word. */
function cleanForm(f) {
  const c = clean(f).replace(/\s+/g, ' ');
  return c || 'normal';
}
function cleanName(s) {
  const t = String(s || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}

/* Moves are compared case-insensitively, so store them normalised. */
function normalizeMoves(list) {
  const out = [];
  const seen = new Set();
  for (const m of Array.isArray(list) ? list : []) {
    const c = clean(m);
    if (c && !seen.has(c)) { seen.add(c); out.push(c); }
  }
  return out.slice(0, 6);
}

function normalizeOwned(raw = {}) {
  const now = Date.now();
  return {
    id: String(raw.id || 'own_' + now + '_' + Math.random().toString(36).slice(2, 7)),
    species: cleanName(raw.species) || 'Unknown',
    form: cleanForm(raw.form),
    moves: normalizeMoves(raw.moves),
    created: Number(raw.created) || now,
    updated: Number(raw.updated) || now,
  };
}

function normalizeBuild(raw = {}) {
  const now = Date.now();
  const league = LEAGUES.includes(raw.league) ? raw.league : 'great';
  const fast = clean(raw.fast), charge1 = clean(raw.charge1), charge2 = clean(raw.charge2);
  return {
    id: String(raw.id || 'bld_' + now + '_' + Math.random().toString(36).slice(2, 7)),
    league,
    species: cleanName(raw.species) || 'Unknown',
    form: cleanForm(raw.form),
    fast,
    charge1,
    charge2,          // optional
    notes: String(raw.notes || '').slice(0, 200),
    created: Number(raw.created) || now,
    updated: Number(raw.updated) || now,
  };
}

/* The moves a build requires. charge2 is optional, so an empty one isn't needed. */
function buildMoves(build) {
  return normalizeMoves([build.fast, build.charge1, build.charge2]);
}

/* Match on species AND form. Owning a regular Azumarill does not mean you own
   the shadow one, so form is part of the lookup, not decoration. */
function findOwned(species, form, owned) {
  const key = clean(species), f = cleanForm(form);
  return (owned || []).find(o => clean(o.species) === key && cleanForm(o.form) === f) || null;
}

/* Which moves does this build still need? Empty array = nothing missing. */
function buildNeeds(build, owned) {
  const entry = findOwned(build.species, build.form, owned);
  if (!entry) return buildMoves(build);
  const have = new Set(normalizeMoves(entry.moves));
  return buildMoves(build).filter(m => !have.has(m));
}

/* The whole app in one function: derived, never typed. */
function buildStatus(build, owned) {
  const entry = findOwned(build.species, build.form, owned);
  if (!entry) return 'missing';
  return buildNeeds(build, owned).length === 0 ? 'built' : 'buildable';
}

function leagueSummary(builds, owned, league) {
  const sum = { league, built: 0, buildable: 0, missing: 0, total: 0 };
  for (const b of builds || []) {
    if (league && b.league !== league) continue;
    sum[buildStatus(b, owned)]++;
    sum.total++;
  }
  return sum;
}

function allLeagueSummaries(builds, owned) {
  return LEAGUES.map(l => leagueSummary(builds, owned, l));
}

function exportJSON(state) {
  return JSON.stringify({ v: 1, owned: state.owned, builds: state.builds }, null, 2);
}

function importJSON(text) {
  const raw = JSON.parse(text);
  if (!raw || typeof raw !== 'object') throw new Error('not an object');
  return {
    owned: (Array.isArray(raw.owned) ? raw.owned : []).map(normalizeOwned),
    builds: (Array.isArray(raw.builds) ? raw.builds : []).map(normalizeBuild),
  };
}

module.exports = { LEAGUES, clean, cleanForm, cleanName, normalizeMoves, normalizeOwned,
                   normalizeBuild, buildMoves, findOwned, buildNeeds, buildStatus,
                   leagueSummary, allLeagueSummaries, exportJSON, importJSON };
