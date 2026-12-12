/* Pure core for the PvP build tracker. No DOM — so tests can require it.
   index.html mirrors this block; keep the two in sync.

   DESIGN (revised 2026-12-12):
   A build is format + Pokemon + form, plus two toggles: `have` (do I own it) and
   `built` (did I make this build). The three states fall out of those two booleans.
   Movesets are deliberately not tracked.

   A "format" is any PvPoke ranking category: the three open leagues plus every cup.
   Cups rotate weekly, so the app has a `currentCup` setting that decides which cup
   gets shown first.

   Invariant: built => have. You cannot have built something you do not own. */

const LEAGUE_IDS = ['great', 'ultra', 'master'];

const CUP_IDS = ['element', 'fantasy', 'fossil', 'retro', 'jungle', 'sunshine',
                 'kanto', 'johto', 'hoenn', 'sinnoh', 'galar', 'championship',
                 'classic', 'premier', 'mega'];

/* Battle Frontier is a Pokemon GO competitive thing of its own (not the mainline
   facility, and not an official league). It has four fixed formats rather than
   a weekly rotation, so it gets its own group in the UI. */
const FRONTIER_IDS = ['bf_aurora', 'bf_onyx', 'bf_ultra', 'bf_master'];

const FORMAT_IDS = [...LEAGUE_IDS, ...CUP_IDS, ...FRONTIER_IDS];

const FORMAT_NAMES = {
  great: 'Great League', ultra: 'Ultra League', master: 'Master League',
  element: 'Element Cup', fantasy: 'Fantasy Cup', fossil: 'Fossil Cup',
  retro: 'Retro Cup', jungle: 'Jungle Cup', sunshine: 'Sunshine Cup',
  kanto: 'Kanto Cup', johto: 'Johto Cup', hoenn: 'Hoenn Cup',
  sinnoh: 'Sinnoh Cup', galar: 'Galar Cup', championship: 'Championship',
  classic: 'Classic Cup', premier: 'Premier Cup', mega: 'Mega Cup',
  bf_aurora: 'Battle Frontier: Aurora', bf_onyx: 'Battle Frontier: Onyx',
  bf_ultra: 'Battle Frontier: Ultra', bf_master: 'Battle Frontier: Master',
};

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

function isCup(id) { return CUP_IDS.includes(id); }
function isFrontier(id) { return FRONTIER_IDS.includes(id); }
function isLeague(id) { return LEAGUE_IDS.includes(id); }

/* Board order: current cup first (if set), then leagues, then other cups, then
   Battle Frontier at the end — it's a separate circuit, not part of the rotation. */
function formatOrder(currentCup) {
  const cup = isCup(currentCup) ? currentCup : null;
  const rest = CUP_IDS.filter(c => c !== cup);
  const base = cup ? [cup, ...LEAGUE_IDS, ...rest] : [...LEAGUE_IDS, ...rest];
  return [...base, ...FRONTIER_IDS];
}

/* Which formats show: leagues, the current cup, and always the Battle Frontier
   group. The other 14 cups are "limited metas" and only appear when asked for.
   The current cup ALWAYS shows — it's this week's actual meta. */
function defaultVisible(currentCup) {
  return formatOrder(currentCup).filter(f =>
    LEAGUE_IDS.includes(f) || isFrontier(f) || f === currentCup);
}

function visibleFormats(currentCup, showLimited) {
  return formatOrder(currentCup).filter(f =>
    LEAGUE_IDS.includes(f) || isFrontier(f) || f === currentCup ||
    (showLimited && isCup(f)));
}

function normalizeBuild(raw = {}) {
  const now = Date.now();
  const built = bool(raw.built);
  // Invariant: built => have. You cannot have built a Pokemon you do not own.
  const have = built ? true : bool(raw.have);
  return {
    id: String(raw.id || 'bld_' + now + '_' + Math.random().toString(36).slice(2, 7)),
    format: FORMAT_IDS.includes(raw.format) ? raw.format : 'great',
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

/* Identity: same format + species + form is the same entry. */
function buildKey(build) {
  return [build.format, clean(build.species), cleanForm(build.form)].join('::');
}

function addBuild(state, raw) {
  const b = normalizeBuild(raw);
  const key = buildKey(b);
  if (state.builds.some(x => buildKey(x) === key)) {
    throw new Error('that Pokemon is already on this format');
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

/* Overlay the bundled PvPoke top 100 onto a format's entries.
   A curated row you already have keeps YOUR entry and toggles but borrows the
   curated rank, so it sorts where it belongs. Rows you don't have appear as
   'missing' and are flagged `curated`. */
function mergeCurated(builds, curated, format) {
  const mine = (builds || []).filter(b => b.format === format);
  const rows = mine.map(b => ({ ...b }));
  const rowByKey = new Map(rows.map(b => [buildKey(b), b]));
  for (const c of ((curated || {})[format] || [])) {
    const probe = normalizeBuild({ format, species: c.species, form: c.form });
    const key = buildKey(probe);
    const existing = rowByKey.get(key);
    if (existing) { existing.rank = c.rank; continue; }
    // Deterministic id: normalizeBuild invents a random one, which would change
    // on every render and make a clicked curated row impossible to find again.
    const added = { ...probe, id: 'curated_' + key, curated: true, rank: c.rank };
    rows.push(added);
    rowByKey.set(key, added);
  }
  return rows.sort((a, b) =>
    (a.rank || 999) - (b.rank || 999) || a.species.localeCompare(b.species));
}

function formatSummary(builds, format) {
  const sum = { format, built: 0, buildable: 0, missing: 0, total: 0 };
  for (const b of builds || []) {
    if (format && b.format !== format) continue;
    sum[buildStatus(b)]++;
    sum.total++;
  }
  return sum;
}

function exportJSON(state) {
  return JSON.stringify({ v: 4, currentCup: state.currentCup || '', builds: state.builds }, null, 2);
}

function importJSON(text) {
  const raw = JSON.parse(text);
  if (!raw || typeof raw !== 'object') throw new Error('not an object');
  return {
    currentCup: isCup(raw.currentCup) ? raw.currentCup : '',
    builds: (Array.isArray(raw.builds) ? raw.builds : []).map(normalizeBuild),
  };
}

module.exports = { LEAGUE_IDS, CUP_IDS, FRONTIER_IDS, FORMAT_IDS, FORMAT_NAMES,
                   clean, cleanForm, cleanName, isCup, isLeague, isFrontier,
                   formatOrder, defaultVisible, visibleFormats, normalizeBuild, buildStatus,
                   buildKey, addBuild, removeBuild, setBuilt, setHave, mergeCurated,
                   formatSummary, exportJSON, importJSON };
