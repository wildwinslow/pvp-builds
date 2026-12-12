const c = require('./core.js');
let pass = 0, fail = 0;
const ok = (cond, n) => { if (cond) { pass++; console.log('  ok  ' + n); } else { fail++; console.log('  FAIL ' + n); } };
const section = s => console.log('== ' + s + ' ==');

section('formats — leagues + Battle Frontier Master only');
{
  ok(c.LEAGUE_IDS.join(',') === 'great,ultra,master', 'three open leagues');
  ok(c.FRONTIER_IDS.join(',') === 'bf_master', 'only Battle Frontier Master survives: ' + c.FRONTIER_IDS.join(','));
  ok(c.FORMAT_IDS.length === 4, 'four formats total: ' + c.FORMAT_IDS.length);
  ok(c.FORMAT_IDS.every(id => c.FORMAT_NAMES[id]), 'every format has a display name');
  ok(c.isFrontier('bf_master') && !c.isFrontier('great'), 'isFrontier discriminates');
  ok(c.isLeague('ultra') && !c.isLeague('bf_master'), 'isLeague discriminates');
  ok(typeof c.isCup === 'undefined', 'isCup is gone — cups are benched');
}

section('formatOrder');
{
  const order = c.formatOrder();
  ok(order.join(',') === 'great,ultra,master,bf_master', 'leagues then frontier: ' + order.join(','));
  ok(order.length === 4, 'four boards');
  ok(c.formatOrder().length === c.formatOrder().length, 'deterministic');
}

section('normalizeBuild');
{
  const b = c.normalizeBuild({ format: 'bf_master', species: '  giratina ', form: ' Altered ' });
  ok(b.format === 'bf_master', 'frontier format kept');
  ok(b.species === 'Giratina', 'species normalised');
  ok(b.form === 'altered', 'form normalised');
  ok(c.normalizeBuild({ format: 'element' }).format === 'great', 'a benched cup id falls back to great');
  ok(c.normalizeBuild({ format: 'nonsense' }).format === 'great', 'unknown format falls back');
  ok(c.normalizeBuild({}).species === 'Unknown', 'blank species gets a default');
  ok(c.normalizeBuild({ species: 'z'.repeat(90) }).species.length === 40, 'species clamped');
  ok(c.normalizeBuild({}).form === 'normal', 'form defaults to normal');
  ok(c.normalizeBuild({ built: 'true' }).built === true, 'string true coerced');
  ok(c.normalizeBuild({ notes: 'x'.repeat(400) }).notes.length === 200, 'notes clamped');
}

section('the invariant: built => have');
{
  ok(c.normalizeBuild({ built: true }).have === true, 'built alone forces have');
  ok(c.normalizeBuild({ built: true, have: false }).have === true, 'built wins over have:false');
  const samples = [c.normalizeBuild({ built: true }), c.normalizeBuild({ have: true }),
                   c.normalizeBuild({}), c.normalizeBuild({ built: true, have: false })];
  ok(samples.every(b => !b.built || b.have), 'invariant holds across samples');
}

section('buildStatus');
{
  ok(c.buildStatus(c.normalizeBuild({ built: true })) === 'built', 'built -> built');
  ok(c.buildStatus(c.normalizeBuild({ have: true })) === 'buildable', 'have only -> buildable');
  ok(c.buildStatus(c.normalizeBuild({})) === 'missing', 'neither -> missing');
}

section('buildKey — format + species + form is identity');
{
  const a = c.normalizeBuild({ format: 'great', species: 'Azumarill' });
  const b = c.normalizeBuild({ format: 'great', species: ' azumarill ', form: 'NORMAL' });
  ok(c.buildKey(a) === c.buildKey(b), 'same entry despite case/padding');
  ok(c.buildKey(a) !== c.buildKey(c.normalizeBuild({ format: 'great', species: 'Azumarill', form: 'shadow' })), 'shadow differs');
  ok(c.buildKey(a) !== c.buildKey(c.normalizeBuild({ format: 'ultra', species: 'Azumarill' })), 'different league differs');
  ok(c.buildKey(a) !== c.buildKey(c.normalizeBuild({ format: 'bf_master', species: 'Azumarill' })), 'frontier differs');
}

section('addBuild is pure and rejects duplicates');
{
  const s0 = { builds: [] };
  const s1 = c.addBuild(s0, { format: 'great', species: 'Azumarill' });
  ok(s0.builds.length === 0, 'original untouched');
  ok(s1.builds.length === 1, 'build appended');
  let threw = false;
  try { c.addBuild(s1, { format: 'great', species: 'Azumarill', form: 'normal' }); } catch (e) { threw = true; }
  ok(threw, 'duplicate rejected');
  ok(c.addBuild(s1, { format: 'great', species: 'Azumarill', form: 'shadow' }).builds.length === 2, 'shadow allowed');
  ok(c.addBuild(s1, { format: 'bf_master', species: 'Azumarill' }).builds.length === 2, 'same species in frontier allowed');
}

section('setBuilt / setHave');
{
  let s = { builds: [] };
  s = c.addBuild(s, { id: 'a', format: 'great', species: 'Azumarill' });
  s = c.setBuilt(s, 'a', true);
  ok(s.builds[0].built && s.builds[0].have, 'building implies having');
  s = c.setBuilt(s, 'a', false);
  ok(!s.builds[0].built && s.builds[0].have, 'un-build keeps ownership');
  s = c.setHave(s, 'a', false);
  ok(!s.builds[0].have && !s.builds[0].built, 'have off clears built');
  s = c.setHave(s, 'a', true);
  ok(s.builds[0].have && !s.builds[0].built, 'have on does not imply built');
  ok(c.setBuilt(s, 'ghost', true).builds.length === 1, 'unknown id is a no-op');
}

section('mergeCurated');
{
  const curated = {
    great: [{ species: 'Azumarill', form: 'normal', rank: 1 },
            { species: 'Quagsire', form: 'shadow', rank: 2 }],
    bf_master: [{ species: 'Giratina', form: 'altered', rank: 1 }],
  };
  const fresh = c.mergeCurated([], curated, 'great');
  ok(fresh.length === 2, 'all curated rows appear');
  ok(fresh.every(b => b.curated), 'flagged curated');
  ok(fresh[1].form === 'shadow', 'form preserved');
  ok(fresh[0].id.startsWith('curated_'), 'deterministic curated id');
  ok(c.mergeCurated([], curated, 'great')[0].id === fresh[0].id, 'id stable across calls');

  const mine = [{ ...c.normalizeBuild({ format: 'great', species: 'Azumarill', built: true }), id: 'mine1' }];
  const merged = c.mergeCurated(mine, curated, 'great');
  ok(merged.length === 2, 'no duplicate for a row you have');
  const mineRow = merged.find(b => b.id === 'mine1');
  ok(mineRow && !mineRow.curated, 'your row is not flagged curated');
  ok(c.buildStatus(mineRow) === 'built', 'your toggle survives');
  ok(mineRow.rank === 1, 'your row borrows the curated rank');
  ok(merged[0].id === 'mine1', 'your row sorts to the top');

  ok(c.mergeCurated([], curated, 'bf_master').length === 1, 'frontier gets its own rows');
  ok(c.mergeCurated([], curated, 'ultra').length === 0, 'unlisted format is empty');
  ok(c.mergeCurated([], null, 'great').length === 0, 'null curated is safe');
}

section('formatSummary');
{
  const builds = [
    c.normalizeBuild({ format: 'great', species: 'Azumarill', built: true }),
    c.normalizeBuild({ format: 'great', species: 'Medicham', have: true }),
    c.normalizeBuild({ format: 'great', species: 'Lickitung' }),
    c.normalizeBuild({ format: 'bf_master', species: 'Giratina' }),
  ];
  const great = c.formatSummary(builds, 'great');
  ok(great.built === 1 && great.buildable === 1 && great.missing === 1, 'great counts each state');
  ok(great.total === 3, 'great excludes frontier');
  ok(c.formatSummary(builds, 'bf_master').total === 1, 'frontier is separate');
  ok(c.formatSummary([], 'great').total === 0, 'empty is safe');
}

section('export / import — v5, no currentCup');
{
  let s = { builds: [] };
  s = c.addBuild(s, { id: 'k', format: 'bf_master', species: 'Giratina', form: 'altered', have: true });
  const text = c.exportJSON(s);
  ok(JSON.parse(text).v === 5, 'versioned 5');
  ok(!('currentCup' in JSON.parse(text)), 'no currentCup field');
  const back = c.importJSON(text);
  ok(back.builds.length === 1, 'count survives');
  ok(back.builds[0].format === 'bf_master' && back.builds[0].form === 'altered', 'fields survive');
  ok(c.importJSON('{"builds":"nope"}').builds.length === 0, 'bad shape becomes empty');
  let threw = false; try { c.importJSON('not json'); } catch (e) { threw = true; }
  ok(threw, 'invalid JSON throws');
}

section('a v4 backup still imports (old cups are dropped, not fatal)');
{
  const v4 = JSON.stringify({
    v: 4, currentCup: 'jungle',
    builds: [{ id: 'old', format: 'element', species: 'Piloswine', form: 'normal', built: true }],
  });
  const back = c.importJSON(v4);
  ok(back.builds.length === 1, 'the entry survives');
  ok(back.builds[0].format === 'great', 'a benched cup format falls back to great');
  ok(back.builds[0].built === true && back.builds[0].have === true, 'toggles survive');
  ok(!('currentCup' in back), 'currentCup is not resurrected');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
