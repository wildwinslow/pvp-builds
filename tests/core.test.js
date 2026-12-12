const c = require('./core.js');
let pass = 0, fail = 0;
const ok = (cond, n) => { if (cond) { pass++; console.log('  ok  ' + n); } else { fail++; console.log('  FAIL ' + n); } };
const section = s => console.log('== ' + s + ' ==');

section('normalizeOwned');
{
  const o = c.normalizeOwned({ species: '  azumarill  ', moves: ['Bubble', 'PLAY ROUGH', 'play rough', 'Ice Beam'] });
  ok(o.species === 'Azumarill', 'species trimmed and capitalised');
  ok(o.moves.join('|') === 'bubble|play rough|ice beam', 'moves lowercased and de-duplicated');
  ok(c.normalizeOwned({}).species === 'Unknown', 'blank species gets a default');
  ok(c.normalizeOwned({ species: 'z'.repeat(90) }).species.length === 40, 'species clamped to 40');
  ok(c.normalizeOwned({ moves: 'nope' }).moves.length === 0, 'non-array moves become empty');
  ok(c.normalizeOwned({ moves: Array.from({length: 12}, (_, i) => 'm' + i) }).moves.length === 6, 'moves capped at 6');
  ok(c.normalizeOwned({}).id.startsWith('own_'), 'id generated');
}

section('normalizeBuild');
{
  const b = c.normalizeBuild({ league: 'ultra', species: 'giratina', fast: 'Shadow Claw', charge1: 'Dragon Claw', charge2: 'Shadow Sneak' });
  ok(b.league === 'ultra', 'valid league kept');
  ok(b.species === 'Giratina', 'species normalised');
  ok(b.fast === 'shadow claw' && b.charge1 === 'dragon claw', 'moves normalised');
  ok(c.normalizeBuild({ league: 'nonsense' }).league === 'great', 'unknown league falls back to great');
  ok(c.normalizeBuild({}).charge2 === '', 'charge2 defaults empty');
  ok(c.normalizeBuild({ notes: 'x'.repeat(400) }).notes.length === 200, 'notes clamped');
}

section('buildMoves');
{
  ok(c.buildMoves(c.normalizeBuild({ fast: 'a', charge1: 'b', charge2: 'c' })).join('|') === 'a|b|c', 'three moves');
  ok(c.buildMoves(c.normalizeBuild({ fast: 'a', charge1: 'b' })).join('|') === 'a|b', 'two moves when charge2 empty');
  ok(c.buildMoves(c.normalizeBuild({ fast: 'a', charge1: 'b', charge2: 'b' })).join('|') === 'a|b', 'duplicate charge move collapses');
}

section('buildStatus — the three states');
{
  const owned = [
    c.normalizeOwned({ species: 'Azumarill', moves: ['bubble', 'play rough', 'ice beam'] }),
    c.normalizeOwned({ species: 'Medicham', moves: ['counter', 'dynamic punch'] }),
  ];

  const built = c.normalizeBuild({ species: 'Azumarill', fast: 'bubble', charge1: 'play rough', charge2: 'ice beam' });
  ok(c.buildStatus(built, owned) === 'built', 'all moves present -> built');

  const buildable = c.normalizeBuild({ species: 'Azumarill', fast: 'bubble', charge1: 'play rough', charge2: 'hydro pump' });
  ok(c.buildStatus(buildable, owned) === 'buildable', 'one move differs -> buildable');
  ok(c.buildNeeds(buildable, owned).join('|') === 'hydro pump', 'needs lists only the missing move');

  const missing = c.normalizeBuild({ species: 'Lickitung', fast: 'lick', charge1: 'body slam' });
  ok(c.buildStatus(missing, owned) === 'missing', 'species not owned -> missing');
  ok(c.buildNeeds(missing, owned).length === 2, 'missing lists every move it needs');

  const caseInsensitive = c.normalizeBuild({ species: 'AZUMARILL', fast: 'BUBBLE', charge1: 'Play Rough' });
  ok(c.buildStatus(caseInsensitive, owned) === 'built', 'matching ignores case');

  const twoMove = c.normalizeBuild({ species: 'Medicham', fast: 'counter', charge1: 'dynamic punch' });
  ok(c.buildStatus(twoMove, owned) === 'built', 'two-move build matches a two-move owned');

  const needsSecond = c.normalizeBuild({ species: 'Medicham', fast: 'counter', charge1: 'dynamic punch', charge2: 'ice punch' });
  ok(c.buildStatus(needsSecond, owned) === 'buildable', 'owned lacks the second charge move');

  ok(c.buildStatus(built, []) === 'missing', 'empty owned list means everything is missing');
}

section('forms — shadow / alolan / therian');
{
  const owned = [
    c.normalizeOwned({ species: 'Azumarill', moves: ['bubble', 'play rough'] }),                        // normal
    c.normalizeOwned({ species: 'Azumarill', form: 'Shadow', moves: ['bubble', 'play rough'] }),        // shadow
    c.normalizeOwned({ species: 'Ninetales', form: 'Alolan', moves: ['powder snow', 'weather ball'] }),
  ];

  // a shadow build is NOT satisfied by a normal Azumarill, and vice versa
  const shadowBuild = c.normalizeBuild({ species: 'Azumarill', form: 'shadow', fast: 'bubble', charge1: 'play rough' });
  ok(c.buildStatus(shadowBuild, owned) === 'built', 'shadow build matches the shadow owned entry');
  ok(c.buildStatus(shadowBuild, [owned[0]]) === 'missing', 'normal Azumarill does NOT satisfy a shadow build');

  const normalBuild = c.normalizeBuild({ species: 'Azumarill', fast: 'bubble', charge1: 'play rough' });
  ok(c.buildStatus(normalBuild, [owned[1]]) === 'missing', 'shadow Azumarill does NOT satisfy a normal build');

  // alolan vs kanto are separate Pokemon
  const alolan = c.normalizeBuild({ species: 'Ninetales', form: 'Alolan', fast: 'powder snow', charge1: 'weather ball' });
  const kanto = c.normalizeBuild({ species: 'Ninetales', fast: 'ember', charge1: 'fire blast' });
  ok(c.buildStatus(alolan, owned) === 'built', 'alolan build matches alolan owned');
  ok(c.buildStatus(kanto, owned) === 'missing', 'kanto build is missing even though alolan is owned');

  // form matching is case and space insensitive
  const messy = c.normalizeBuild({ species: 'Azumarill', form: '  SHADOW  ', fast: 'bubble', charge1: 'play rough' });
  ok(c.buildStatus(messy, owned) === 'built', 'form match ignores case and padding');

  // default form is 'normal' on both sides, so omitting it keeps working
  ok(c.normalizeOwned({ species: 'Azumarill' }).form === 'normal', 'owned defaults to normal');
  ok(c.normalizeBuild({ species: 'Azumarill' }).form === 'normal', 'build defaults to normal');
  ok(c.buildStatus(normalBuild, owned) === 'built', 'omitted form still matches omitted form');

  // a wrong-moves shadow is buildable, not missing
  const shadowWrong = c.normalizeBuild({ species: 'Azumarill', form: 'shadow', fast: 'bubble', charge1: 'hydro pump' });
  ok(c.buildStatus(shadowWrong, owned) === 'buildable', 'shadow with wrong move is buildable, not missing');
  ok(c.buildNeeds(shadowWrong, owned).join('|') === 'hydro pump', 'needs reports the missing move on the shadow');

  // two entries of the same species, different forms, coexist
  ok(owned.filter(o => o.species === 'Azumarill').length === 2, 'normal and shadow coexist as separate entries');
}

section('leagueSummary');
{
  const owned = [c.normalizeOwned({ species: 'Azumarill', moves: ['bubble', 'play rough'] })];
  const builds = [
    c.normalizeBuild({ league: 'great', species: 'Azumarill', fast: 'bubble', charge1: 'play rough' }),
    c.normalizeBuild({ league: 'great', species: 'Azumarill', fast: 'bubble', charge1: 'hydro pump' }),
    c.normalizeBuild({ league: 'great', species: 'Lickitung', fast: 'lick', charge1: 'body slam' }),
    c.normalizeBuild({ league: 'master', species: 'Giratina', fast: 'shadow claw', charge1: 'dragon claw' }),
  ];
  const great = c.leagueSummary(builds, owned, 'great');
  ok(great.built === 1 && great.buildable === 1 && great.missing === 1, 'great counts each state');
  ok(great.total === 3, 'great total excludes master');
  const master = c.leagueSummary(builds, owned, 'master');
  ok(master.total === 1 && master.missing === 1, 'master is separate');
  const all = c.leagueSummary(builds, owned, null);
  ok(all.total === 4, 'no league filter counts everything');
  const empty = c.leagueSummary([], [], 'great');
  ok(empty.total === 0 && empty.built === 0, 'empty is safe');
}

section('allLeagueSummaries');
{
  const sums = c.allLeagueSummaries([], []);
  ok(sums.length === 3, 'one row per league');
  ok(sums.map(s => s.league).join(',') === 'great,ultra,master', 'in league order');
}

section('export / import');
{
  let state = { owned: [], builds: [] };
  state.owned.push(c.normalizeOwned({ id: 'o1', species: 'Azumarill', moves: ['bubble'] }));
  state.builds.push(c.normalizeBuild({ id: 'b1', league: 'ultra', species: 'Giratina', fast: 'shadow claw' }));
  const text = c.exportJSON(state);
  ok(JSON.parse(text).v === 1, 'versioned');
  const back = c.importJSON(text);
  ok(back.owned.length === 1 && back.builds.length === 1, 'counts survive');
  ok(back.builds[0].league === 'ultra' && back.builds[0].species === 'Giratina', 'fields survive');
  ok(c.importJSON('{"owned":"nope"}').owned.length === 0, 'bad shape becomes empty');
  let threw = false; try { c.importJSON('not json'); } catch (e) { threw = true; }
  ok(threw, 'invalid JSON throws');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
