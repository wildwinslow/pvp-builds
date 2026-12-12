#!/usr/bin/env python3
"""Refresh the PvPoke curated list and publish it if it changed.

Runs unattended from cron. Nothing in the repo is touched until the new data has
been fetched, diffed, and validated — a bad fetch or a malformed list can never
reach the live site.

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

sys.path.insert(0, os.path.join(REPO, 'tools'))
from build_curated import FORMATS, TOP_N, curate, fetch  # noqa: E402


def run(args):
    """Run a command as an argument list. No shell, so nothing can be injected."""
    return subprocess.run(args, cwd=REPO, capture_output=True, text=True)


def build_candidate():
    """Fetch and shape the new list. Writes only to /tmp."""
    out = {}
    for fmt_id in FORMATS:
        out[fmt_id] = curate(fetch(fmt_id))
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
    for fmt_id in FORMATS:
        rows = cur.get(fmt_id)
        if not isinstance(rows, list):
            problems.append('%s: missing or not a list' % fmt_id)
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
    return problems


def diff(old_cur, new_cur):
    out = []
    for fmt_id in FORMATS:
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
        lines.append('')
        lines.append('%s:' % FORMATS[fmt_id][0].upper())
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
