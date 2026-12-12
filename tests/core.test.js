const c = require('./core.js');
let pass = 0, fail = 0;
const ok = (cond, n) => { if (cond) { pass++; console.log('  ok  ' + n); } else { fail++; console.log('  FAIL ' + n); } };
const section = s => console.log('== ' + s + ' ==');

section('normalizeBuild');
{
  const b = c.normalizeBuild({ league: 'ultra', species: '  giratina ', form: ' Altered ' });
  ok(b.league === 'ultra', 'valid league kept');
  ok(b.species === 'Giratina', 'species trimmed and capitalised');
  ok(b.form === 'altered', 'form lowercased');
  ok(b.built === false && b.have === false, 'defaults to not built, not owned');
  ok(c.normalizeBuild({ league: 'nonsense' }).league === 'great', 'unknown league falls back');
  ok(c.normalizeBuild({}).species === 'Unknown', 'blank species gets a default');
  ok(c.normalizeBuild({ species: 'z'.repeat(90) }).species.length === 40, 'species clamped');
  ok(c.normalizeBuild({}).form === 'normal', 'form defaults to normal');
  ok(c.normalizeBuild({}).id.startsWith('bld_'), 'id generated');
  ok(c.normalizeBuild({ notes: 'x'.repeat(400) }).notes.length === 200, 'notes clamped');
  ok(c.normalizeBuild({ built: 'true' }).built === true, 'string true coerced');
  ok(c.normalizeBuild({ have: 1 }).have === true, 'number 1 coerced');
}

section('the invariant: built => have');
{
  ok(c.normalizeBuild({ built: true }).have === true, 'built alone forces have');
  ok(c.normalizeBuild({ built: true, have: false }).have === true, 'built wins over have:false');
  ok(c.normalizeBuild({ have: true, built: true }).built === true, 'both true is fine');
  // no build in any state may violate it
  const samples = [
    c.normalizeBuild({ built: true }), c.normalizeBuild({ have: true }),
    c.normalizeBuild({}), c.normalizeBuild({ built: true, have: false }),
  ];
  ok(samples.every(b => !b.built || b.have), 'invariant holds across samples');
}

section('buildStatus — derived from two booleans');
{
  ok(c.buildStatus(c.normalizeBuild({ built: true })) === 'built', 'built -> built');
  ok(c.buildStatus(c.normalizeBuild({ have: true })) === 'buildable', 'have only -> buildable');
  ok(c.buildStatus(c.normalizeBuild({})) === 'missing', 'neither -> missing');
  ok(c.buildStatus(c.normalizeBuild({ built: false, have: false })) === 'missing', 'explicit false -> missing');
  ok(c.buildStatus(c.normalizeBuild({ built: true, have: true })) === 'built', 'both true -> built');
}

section('buildKey — league + species + form is identity');
{
  const a = c.normalizeBuild({ league: 'great', species: 'Azumarill' });
  const b = c.normalizeBuild({ league: 'great', species: ' azumarill ', form: 'NORMAL' });
  ok(c.buildKey(a) === c.buildKey(b), 'same entry despite case/padding');
  const shadow = c.normalizeBuild({ league: 'great', species: 'Azumarill', form: 'shadow' });
  ok(c.buildKey(a) !== c.buildKey(shadow), 'shadow is a different entry');
  const ultra = c.normalizeBuild({ league: 'ultra', species: 'Azumarill' });
  ok(c.buildKey(a) !== c.buildKey(ultra), 'different league is a different entry');
  // movesets are NOT part of identity any more
  ok(c.buildKey(a) === c.buildKey(c.normalizeBuild({ league: 'great', species: 'Azumarill' })),
     'no move fields in the key');
}

section('addBuild is pure and rejects duplicates');
{
  const s0 = { builds: [] };
  const s1 = c.addBuild(s0, { league: 'great', species: 'Azumarill' });
  ok(s0.builds.length === 0, 'original untouched');
  ok(s1.builds.length === 1, 'build appended');

  let threw = false;
  try { c.addBuild(s1, { league: 'great', species: 'Azumarill', form: 'normal' }); } catch (e) { threw = true; }
  ok(threw, 'duplicate league+species+form rejected');

  const s2 = c.addBuild(s1, { league: 'great', species: 'Azumarill', form: 'shadow' });
  ok(s2.builds.length === 2, 'shadow form is allowed alongside normal');

  const s3 = c.addBuild(s2, { league: 'ultra', species: 'Azumarill' });
  ok(s3.builds.length === 3, 'same species in another league is allowed');
}

section('removeBuild');
{
  let s = { builds: [] };
  s = c.addBuild(s, { id: 'x', species: 'Azumarill' });
  s = c.addBuild(s, { id: 'y', species: 'Lickitung' });
  const s2 = c.removeBuild(s, 'x');
  ok(s2.builds.length === 1 && s.builds.length === 2, 'remove is pure');
  ok(s2.builds[0].id === 'y', 'the right one was removed');
  ok(c.removeBuild(s, 'nope').builds.length === 2, 'unknown id is a no-op');
}

section('setBuilt');
{
  let s = { builds: [] };
  s = c.addBuild(s, { id: 'a', species: 'Azumarill' });            // missing
  s = c.setBuilt(s, 'a', true);
  ok(s.builds[0].built === true && s.builds[0].have === true, 'building implies having');
  ok(c.buildStatus(s.builds[0]) === 'built', 'now reads as built');

  s = c.setBuilt(s, 'a', false);
  ok(s.builds[0].built === false, 'un-built');
  ok(s.builds[0].have === true, 'still have the Pokemon after un-building');
  ok(c.buildStatus(s.builds[0]) === 'buildable', 'now reads as buildable');

  // un-building from an owned state must not lose ownership
  let s2 = { builds: [] };
  s2 = c.addBuild(s2, { id: 'b', species: 'Medicham', have: true });
  s2 = c.setBuilt(s2, 'b', true);
  s2 = c.setBuilt(s2, 'b', false);
  ok(s2.builds[0].have === true, 'ownership survives a build/unbuild cycle');
  ok(c.setBuilt(s, 'ghost', true).builds.length === 1, 'unknown id is a no-op');
}

section('setHave');
{
  let s = { builds: [] };
  s = c.addBuild(s, { id: 'a', species: 'Azumarill', built: true });
  s = c.setHave(s, 'a', false);
  ok(s.builds[0].have === false, 'have turned off');
  ok(s.builds[0].built === false, 'built cleared to protect the invariant');
  ok(c.buildStatus(s.builds[0]) === 'missing', 'now reads as missing');

  s = c.setHave(s, 'a', true);
  ok(s.builds[0].have === true && s.builds[0].built === false, 'have on does not imply built');
  ok(c.buildStatus(s.builds[0]) === 'buildable', 'now reads as buildable');

  let s2 = { builds: [] };
  s2 = c.addBuild(s2, { id: 'b', species: 'Medicham', have: true, built: true });
  s2 = c.setHave(s2, 'b', true);
  ok(s2.builds[0].built === true, 're-asserting have keeps built');
}

section('mergeCurated — overlay the PvPoke top 100');
{
  const curated = {
    great: [
      { species: 'Azumarill', form: 'normal', rank: 1 },
      { species: 'Quagsire', form: 'shadow', rank: 2 },
      { species: 'Lickitung', form: 'normal', rank: 3 },
    ],
    ultra: [{ species: 'Giratina', form: 'altered', rank: 1 }],
  };

  // empty list: all curated rows appear as missing and are flagged
  const fresh = c.mergeCurated([], curated, 'great');
  ok(fresh.length === 3, 'all curated rows appear when you have none');
  ok(fresh.every(b => b.curated === true), 'every fresh row is flagged curated');
  ok(fresh.every(b => c.buildStatus(b) === 'missing'), 'fresh curated rows read as missing');
  ok(fresh.map(b => b.rank).join(',') === '1,2,3', 'ranks preserved');
  ok(fresh[1].form === 'shadow', 'form preserved from curated data');

  // a row you already have wins — no duplicate, your toggles are respected
  const mine = [{ ...c.normalizeBuild({ league: 'great', species: 'Azumarill', built: true }), id: 'mine1' }];
  const merged = c.mergeCurated(mine, curated, 'great');
  ok(merged.length === 3, 'no duplicate for a row you already have');
  const mineRow = merged.find(b => b.id === 'mine1');
  ok(mineRow && !mineRow.curated, 'your own row is not flagged curated');
  ok(c.buildStatus(mineRow) === 'built', 'your built toggle survives the merge');

  // league isolation
  ok(c.mergeCurated([], curated, 'ultra').length === 1, 'ultra gets only its own curated rows');
  ok(c.mergeCurated([], curated, 'master').length === 0, 'master gets none');
  ok(c.mergeCurated([], null, 'great').length === 0, 'null curated is safe');
  ok(c.mergeCurated([], {}, 'great').length === 0, 'empty curated is safe');

  // ordering: by rank, and your own rows sort by rank too
  const sorted = c.mergeCurated(mine, curated, 'great');
  ok(sorted.map(b => b.rank).join(',') === '1,2,3', 'merged list stays rank-ordered');
}

section('leagueSummary');
{
  const builds = [
    c.normalizeBuild({ league: 'great', species: 'Azumarill', built: true }),
    c.normalizeBuild({ league: 'great', species: 'Medicham', have: true }),
    c.normalizeBuild({ league: 'great', species: 'Lickitung' }),
    c.normalizeBuild({ league: 'master', species: 'Dialga' }),
  ];
  const great = c.leagueSummary(builds, 'great');
  ok(great.built === 1 && great.buildable === 1 && great.missing === 1, 'great counts each state');
  ok(great.total === 3, 'great excludes master');
  ok(c.leagueSummary(builds, 'ultra').total === 0, 'empty league is zero');
  ok(c.leagueSummary(builds, null).total === 4, 'no filter counts all');
  ok(c.leagueSummary([], 'great').total === 0, 'empty list is safe');
}

section('allLeagueSummaries');
{
  const sums = c.allLeagueSummaries([]);
  ok(sums.length === 3, 'one row per league');
  ok(sums.map(s => s.league).join(',') === 'great,ultra,master', 'in league order');
}

section('export / import');
{
  let s = { builds: [] };
  s = c.addBuild(s, { id: 'k', league: 'ultra', species: 'Giratina', form: 'altered', have: true });
  const text = c.exportJSON(s);
  ok(JSON.parse(text).v === 3, 'versioned 3');
  const back = c.importJSON(text);
  ok(back.builds.length === 1, 'round-trip count');
  ok(back.builds[0].league === 'ultra' && back.builds[0].form === 'altered', 'fields survive');
  ok(back.builds[0].have === true && back.builds[0].built === false, 'toggles survive');
  ok(c.importJSON('{"builds":"nope"}').builds.length === 0, 'bad shape becomes empty');
  let threw = false; try { c.importJSON('not json'); } catch (e) { threw = true; }
  ok(threw, 'invalid JSON throws');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
