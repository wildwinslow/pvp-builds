#!/usr/bin/env python3
"""Refresh the PvPoke curated list and publish it if it changed.

Runs unattended from cron. Nothing in the repo is touched until the new data has
been fetched, diffed, and validated.

CRITICAL — read before changing which formats are tracked:
PvPoke keeps serving data files (HTTP 200) for RETIRED cups. Trusting the status
code bundled 10 dead cup snapshots and 3 dead Battle Frontier formats. Every
format must be validated against gamemaster.json, which is the authoritative list
of what currently exists. A format not in the gamemaster is SKIPPED, not bundled.

Steps:
  1. fetch fresh rankings into /tmp (repo untouched)
  2. compare against the blob currently inlined in index.html
  3. identical -> print nothing (silent run, no notification)
  4. different -> validate hard, then write + inject + test + commit + push
  5. print a change report (this becomes the Telegram notification)

On any failure the repo is restored to HEAD and nothing is pushed.
"""
import json
import os
import re
import subprocess
import sys

REPO = '/opt/data/pvp-builds'
CURATED = os.path.join(REPO, 'curated.json')
INDEX = os.path.join(REPO, 'index.html')
SCRATCH = '/tmp/curated_candidate.json'
GM_URL = 'https://pvpoke.com/data/gamemaster.json'
TOP_N = 100

# format id -> (display name, CP cap, pvpoke path). Cups are BENCHED: only add one
# here if you have confirmed it is in the gamemaster, and add the gamemaster check.
FORMATS = {
    'great':     ('Great League',             1500,  'all'),
    'ultra':     ('Ultra League',             2500,  'all'),
    'master':    ('Master League',            10000, 'all'),
    'bf_master': ('Battle Frontier: Master',  10000, 'battlefrontiermaster'),
}

FORMS = {
    'shadow': 'Shadow', 'alola': 'Alolan', 'galar': 'Galarian', 'hisui': 'Hisuian',
    'paldea': 'Paldean', 'complete': 'Complete', 'origin': 'Origin',
    'therian': 'Therian', 'incarnate': 'Incarnate', 'crowned_sword': 'Crowned Sword',
    'crowned_shield': 'Crowned Shield', 'white': 'White', 'black': 'Black',
    'resolute': 'Resolute', 'sky': 'Sky', 'land': 'Land', 'altered': 'Altered',
    'attack': 'Attack', 'defense': 'Defense', 'speed': 'Speed', 'plant': 'Plant',
    'sandy': 'Sandy', 'trash': 'Trash', 'wash': 'Wash', 'super': 'Super',
    'small': 'Small', 'large': 'Large', 'average': 'Average', 'midnight': 'Midnight',
    'dusk': 'Dusk', 'dawn': 'Dawn', 'mega': 'Mega', 'mega_x': 'Mega X',
    'mega_y': 'Mega Y', 'primal': 'Primal', 'black_white': 'Black/White',
    'busted': 'Busted', 'disguised': 'Disguised', 'hero': 'Hero', 'douse': 'Douse',
    'zen': 'Zen',
}


def run(args):
    """Run a command as an argument list. No shell, so nothing can be injected."""
    return subprocess.run(args, cwd=REPO, capture_output=True, text=True)


def http_json(url):
    # PvPoke rejects Python's default user-agent with a 403.
    req = urllib_request(url)
    with req as resp:
        return json.load(resp)


def urllib_request(url):
    import urllib.request
    return urllib.request.urlopen(
        urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=30)


def live_cup_names():
    """The authoritative list of what currently exists."""
    gm = http_json(GM_URL)
    return {c.get('name') for c in gm.get('cups', [])}


def split_species(species_id, species_name):
    parts = species_id.split('_')
    form_parts = []
    while len(parts) > 1 and parts[-1] in FORMS:
        form_parts.insert(0, parts.pop())
    if form_parts:
        return (' '.join(p.capitalize() for p in parts),
                ' '.join(FORMS[p] for p in form_parts))
    return (species_name or ' '.join(p.capitalize() for p in parts)), 'normal'


def curate(data):
    seen, rows = set(), []
    for entry in data:
        if len(rows) >= TOP_N:
            break
        species, form = split_species(entry['speciesId'], entry.get('speciesName'))
        key = (species.lower(), form.lower())
        if key in seen:
            continue          # same Pokemon, different moveset: one checklist row
        seen.add(key)
        rows.append({'species': species, 'form': form, 'rank': len(rows) + 1})
    return rows


def build_candidate():
    """Fetch and shape the new list. Writes only to /tmp."""
    live = live_cup_names()
    out = {}
    for fmt_id, (_name, cp, path) in FORMATS.items():
        # A cup-backed format MUST still be in the gamemaster. This is the check
        # that stops retired formats from being bundled as frozen snapshots.
        if path != 'all' and path not in live:
            print('  SKIP %s (%s retired)' % (fmt_id, path), file=sys.stderr)
            continue
        url = 'https://pvpoke.com/data/rankings/%s/overall/rankings-%d.json' % (path, cp)
        out[fmt_id] = curate(http_json(url))
    with open(SCRATCH, 'w') as f:
        json.dump(out, f, separators=(',', ':'))
    return out


def current_blob():
    src = open(INDEX).read()
    m = re.search(r'const CURATED = (\{.*?\});\n', src, re.S)
    if not m:
        raise SystemExit('ABORT: could not find the CURATED line in index.html')
    return m.group(1)


def validate(cur):
    """Hard gates. Anything unexpected aborts before the repo is touched."""
    problems = []
    if not cur:
        return ['no formats at all — refusing to publish an empty list']
    for fmt_id in FORMATS:
        rows = cur.get(fmt_id)
        if rows is None:
            continue          # legitimately skipped (retired)
        if not isinstance(rows, list):
            problems.append('%s: not a list' % fmt_id)
            continue
        if len(rows) != TOP_N:
            problems.append('%s: expected %d rows, got %d' % (fmt_id, TOP_N, len(rows)))
        bad = [r for r in rows
               if not r.get('species') or not isinstance(r.get('rank'), int)]
        if bad:
            problems.append('%s: malformed row %r' % (fmt_id, bad[0]))
        keys = [(r['species'].lower(), r['form'].lower()) for r in rows
                if r.get('species') and r.get('form')]
        if len(set(keys)) != len(keys):
            problems.append('%s: duplicate species+form entries' % fmt_id)
    # the three leagues must always survive
    for required in ('great', 'ultra', 'master'):
        if required not in cur:
            problems.append('%s is missing — the open leagues must never be dropped' % required)
    return problems


def diff(old_cur, new_cur):
    out = []
    for fmt_id in set(list(old_cur) + list(new_cur)):
        o = {(r['species'], r['form']) for r in old_cur.get(fmt_id, [])}
        n = {(r['species'], r['form']) for r in new_cur.get(fmt_id, [])}
        entered, left = sorted(n - o), sorted(o - n)
        if entered or left:
            out.append((fmt_id, entered, left))
    return out


def label(pair):
    sp, form = pair
    return sp if form == 'normal' else '%s (%s)' % (sp, form)


def restore():
    run(['git', 'checkout', '--', 'index.html', 'curated.json'])


def main():
    with open(CURATED) as f:
        old_cur = json.load(f)
    old_blob = current_blob()

    try:
        new_cur = build_candidate()
    except Exception as e:
        raise SystemExit('ABORT: fetch failed (%s) - repo untouched' % e)

    new_blob = json.dumps(new_cur, separators=(',', ':'))
    if new_blob == old_blob:
        return                      # silent: no change, nothing to report

    problems = validate(new_cur)
    if problems:
        raise SystemExit('ABORT: new data failed validation (repo untouched):\n  ' +
                         '\n  '.join(problems))

    changes = diff(old_cur, new_cur)

    src = open(INDEX).read()
    src = re.sub(r'const CURATED = \{.*?\};\n',
                 'const CURATED = ' + new_blob + ';\n', src, count=1, flags=re.S)
    open(INDEX, 'w').write(src)
    with open(CURATED, 'w') as f:
        f.write(new_blob)

    t = run(['npm', 'test'])
    if t.returncode != 0:
        restore()
        raise SystemExit('ABORT: tests failed, repo restored. Tail:\n' +
                         '\n'.join((t.stdout + t.stderr).strip().splitlines()[-8:]))

    run(['git', 'add', '-A'])
    run(['git', 'commit', '-q', '-m', 'Auto-refresh PvPoke curated list'])
    p = run(['git', 'push', '-q', 'origin', 'main'])
    if p.returncode != 0:
        restore()
        raise SystemExit('ABORT: push failed, repo restored:\n' + p.stderr.strip()[:400])

    lines = ['PvPoke meta changed - curated list updated and live.']
    for fmt_id, entered, left in changes:
        name = FORMATS.get(fmt_id, (fmt_id,))[0]
        lines.append('')
        lines.append('%s:' % name.upper())
        if entered:
            lines.append('  in:  ' + ', '.join(label(x) for x in entered[:8]) +
                         (' ...' if len(entered) > 8 else ''))
        if left:
            lines.append('  out: ' + ', '.join(label(x) for x in left[:8]) +
                         (' ...' if len(left) > 8 else ''))
    if not changes:
        lines.append('')
        lines.append('No entries entered or left the top 100 - only ranks shifted.')
    print('\n'.join(lines))


if __name__ == '__main__':
    main()
