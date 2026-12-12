const c = require('./core.js');
let pass = 0, fail = 0;
const ok = (cond, n) => { if (cond) { pass++; console.log('  ok  ' + n); } else { fail++; console.log('  FAIL ' + n); } };
const section = s => console.log('== ' + s + ' ==');

section('formats');
{
  ok(c.LEAGUE_IDS.join(',') === 'great,ultra,master', 'three open leagues');
  ok(c.CUP_IDS.length === 15, 'fifteen cups: ' + c.CUP_IDS.length);
  ok(c.FORMAT_IDS.length === 22, 'twenty-two formats total');
  ok(c.FORMAT_IDS.every(id => c.FORMAT_NAMES[id]), 'every format has a display name');
  ok(c.isCup('element') && !c.isCup('great'), 'isCup discriminates');
  ok(c.isLeague('ultra') && !c.isLeague('retro'), 'isLeague discriminates');
}

section('Battle Frontier');
{
  ok(c.FRONTIER_IDS.length === 4, 'four Battle Frontier formats');
  ok(c.FRONTIER_IDS.join(',') === 'bf_aurora,bf_onyx,bf_ultra,bf_master', 'ids in order');
  ok(c.FRONTIER_IDS.every(id => c.FORMAT_NAMES[id]), 'all have display names');
  ok(c.FRONTIER_IDS.every(id => c.FORMAT_IDS.includes(id)), 'all are valid formats');
  ok(c.isFrontier('bf_aurora') && !c.isFrontier('great'), 'isFrontier discriminates');
  ok(!c.isCup('bf_onyx'), 'Battle Frontier is NOT a cup');
  ok(!c.isLeague('bf_master'), 'and not a league either');
}

section('formatOrder — current cup first, Battle Frontier last');
{
  const none = c.formatOrder('');
  ok(none.slice(0, 3).join(',') === 'great,ultra,master', 'leagues first');
  ok(none.slice(-4).join(',') === 'bf_aurora,bf_onyx,bf_ultra,bf_master', 'frontier at the end');
  ok(none.length === 22, 'all 22 formats: ' + none.length);
  const withCup = c.formatOrder('jungle');
  ok(withCup[0] === 'jungle', 'cup first');
  ok(withCup.slice(-4).join(',') === c.FRONTIER_IDS.join(','), 'frontier still last');
  ok(withCup.length === 22, 'still all formats');
}

section('defaultVisible — frontier always shows, other cups hidden');
{
  const v = c.defaultVisible('');
  ok(v.length === 7, '3 leagues + 4 frontier: ' + v.length);
  ok(v.includes('bf_aurora') && v.includes('bf_master'), 'frontier visible by default');
  ok(!v.includes('element') && !v.includes('retro'), 'other cups hidden');
  const withCup = c.defaultVisible('jungle');
  ok(withCup.length === 8, 'cup adds one: ' + withCup.length);
  ok(withCup[0] === 'jungle', 'cup is first');
  ok(withCup.includes('bf_onyx'), 'frontier still visible');
  ok(c.defaultVisible('bf_aurora').length === 7, 'a frontier id is not treated as a cup');
}

section('normalizeBuild with frontier formats');
{
  ok(c.normalizeBuild({ format: 'bf_onyx', species: 'Regirock' }).format === 'bf_onyx', 'frontier format kept');
  ok(c.normalizeBuild({ format: 'nonsense' }).format === 'great', 'unknown still falls back');
  const a = c.normalizeBuild({ format: 'bf_aurora', species: 'Dachsbun' });
  const b = c.normalizeBuild({ format: 'bf_onyx', species: 'Dachsbun' });
  ok(c.buildKey(a) !== c.buildKey(b), 'same Pokemon in two frontier formats is separate');
}

section('formatOrder — current cup goes first');
{
  const none = c.formatOrder('');
  ok(none.slice(0, 3).join(',') === 'great,ultra,master', 'no cup: leagues first');
  ok(none.length === 22, 'all formats present');
  const withCup = c.formatOrder('jungle');
  ok(withCup[0] === 'jungle', 'current cup is first');
  ok(withCup.slice(1, 4).join(',') === 'great,ultra,master', 'leagues follow');
  ok(withCup.length === 22, 'still all formats');
  ok(withCup.filter(f => f === 'jungle').length === 1, 'cup not duplicated');
  ok(c.formatOrder('nonsense')[0] === 'great', 'invalid cup falls back to leagues-first');
  ok(c.formatOrder('great')[0] === 'great', 'a league id is not treated as a cup');
}

section('normalizeBuild');
{
  const b = c.normalizeBuild({ format: 'jungle', species: '  piloswine ', form: ' Shadow ' });
  ok(b.format === 'jungle', 'valid format kept');
  ok(b.species === 'Piloswine', 'species normalised');
  ok(b.form === 'shadow', 'form normalised');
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
  ok(c.buildKey(a) !== c.buildKey(c.normalizeBuild({ format: 'ultra', species: 'Azumarill' })), 'different format differs');
  ok(c.buildKey(a) !== c.buildKey(c.normalizeBuild({ format: 'jungle', species: 'Azumarill' })), 'different cup differs');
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
  ok(c.addBuild(s1, { format: 'jungle', species: 'Azumarill' }).builds.length === 2, 'same species in a cup allowed');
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
    jungle: [{ species: 'Piloswine', form: 'normal', rank: 1 }],
  };
  const fresh = c.mergeCurated([], curated, 'great');
  ok(fresh.length === 2, 'all curated rows appear');
  ok(fresh.every(b => b.curated), 'flagged curated');
  ok(fresh[1].form === 'shadow', 'form preserved');
  ok(fresh[0].id === fresh[0].id && fresh[0].id.startsWith('curated_'), 'deterministic curated id');

  const mine = [{ ...c.normalizeBuild({ format: 'great', species: 'Azumarill', built: true }), id: 'mine1' }];
  const merged = c.mergeCurated(mine, curated, 'great');
  ok(merged.length === 2, 'no duplicate for a row you have');
  const mineRow = merged.find(b => b.id === 'mine1');
  ok(mineRow && !mineRow.curated, 'your row is not flagged curated');
  ok(c.buildStatus(mineRow) === 'built', 'your toggle survives');
  ok(mineRow.rank === 1, 'your row borrows the curated rank');
  ok(merged[0].id === 'mine1', 'your row sorts to the top by rank');

  ok(c.mergeCurated([], curated, 'jungle').length === 1, 'cup gets its own rows');
  ok(c.mergeCurated([], curated, 'ultra').length === 0, 'unlisted format is empty');
  ok(c.mergeCurated([], null, 'great').length === 0, 'null curated is safe');
}

section('formatSummary');
{
  const builds = [
    c.normalizeBuild({ format: 'great', species: 'Azumarill', built: true }),
    c.normalizeBuild({ format: 'great', species: 'Medicham', have: true }),
    c.normalizeBuild({ format: 'great', species: 'Lickitung' }),
    c.normalizeBuild({ format: 'jungle', species: 'Piloswine' }),
  ];
  const great = c.formatSummary(builds, 'great');
  ok(great.built === 1 && great.buildable === 1 && great.missing === 1, 'great counts each state');
  ok(great.total === 3, 'great excludes the cup');
  ok(c.formatSummary(builds, 'jungle').total === 1, 'cup is separate');
  ok(c.formatSummary([], 'great').total === 0, 'empty is safe');
}

section('export / import');
{
  let s = { currentCup: 'jungle', builds: [] };
  s = c.addBuild(s, { id: 'k', format: 'ultra', species: 'Giratina', form: 'altered', have: true });
  const text = c.exportJSON(s);
  ok(JSON.parse(text).v === 4, 'versioned 4');
  const back = c.importJSON(text);
  ok(back.builds.length === 1, 'count survives');
  ok(back.builds[0].format === 'ultra' && back.builds[0].form === 'altered', 'fields survive');
  ok(back.currentCup === 'jungle', 'currentCup survives');
  ok(c.importJSON('{"builds":"nope"}').builds.length === 0, 'bad shape becomes empty');
  ok(c.importJSON('{"currentCup":"bogus","builds":[]}').currentCup === '', 'invalid cup dropped');
  let threw = false; try { c.importJSON('not json'); } catch (e) { threw = true; }
  ok(threw, 'invalid JSON throws');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
