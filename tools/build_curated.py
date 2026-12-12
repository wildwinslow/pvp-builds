"""Build the curated PvP checklist from PvPoke's live rankings.

Covers the three open leagues plus every cup PvPoke publishes. Each format has a
CP cap and a PvPoke path; cups use their own path, leagues use 'all'.

Re-run to refresh the meta:  python3 tools/build_curated.py
"""
import json
import urllib.request

# id -> (display name, CP cap, pvpoke path)
FORMATS = {
    # open leagues
    'great':       ('Great League',    1500,  'all'),
    'ultra':       ('Ultra League',    2500,  'all'),
    'master':      ('Master League',   10000, 'all'),
    # cups (Cp caps verified against PvPoke 2026-12-12)
    'element':     ('Element Cup',     1500,  'element'),
    'fantasy':     ('Fantasy Cup',     1500,  'fantasy'),
    'fossil':      ('Fossil Cup',      1500,  'fossil'),
    'retro':       ('Retro Cup',       1500,  'retro'),
    'jungle':      ('Jungle Cup',      1500,  'jungle'),
    'sunshine':    ('Sunshine Cup',    1500,  'sunshine'),
    'kanto':       ('Kanto Cup',       1500,  'kanto'),
    'johto':       ('Johto Cup',       1500,  'johto'),
    'hoenn':       ('Hoenn Cup',       1500,  'hoenn'),
    'sinnoh':      ('Sinnoh Cup',      1500,  'sinnoh'),
    'galar':       ('Galar Cup',       1500,  'galar'),
    'championship': ('Championship',   1500,  'championship'),
    'classic':     ('Classic Cup',     1500,  'classic'),
    'premier':     ('Premier Cup',     1500,  'premier'),
    'mega':        ('Mega Cup',        1500,  'mega'),
    # Battle Frontier (a Pokémon GO thing, not the mainline facility). Slugs are
    # irregular: the two 1500 formats are bare names, the CP variants are concatenated.
    'bf_aurora':   ('Battle Frontier: Aurora', 1500,  'aurora'),
    'bf_onyx':     ('Battle Frontier: Onyx',   1500,  'onyx'),
    'bf_ultra':    ('Battle Frontier: Ultra',  2500,  'battlefrontierultra'),
    'bf_master':   ('Battle Frontier: Master', 10000, 'battlefrontiermaster'),
}

LEAGUE_IDS = ['great', 'ultra', 'master']
TOP_N = 100

# speciesId suffixes that mean a FORM, not a moveset.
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
    'zen': 'Zen', 'galarian_zen': 'Galarian Zen',
}


def split_species(species_id, species_name):
    """Return (species, form) from PvPoke's snake-case id + display name."""
    parts = species_id.split('_')
    form_parts = []
    while len(parts) > 1 and parts[-1] in FORMS:
        form_parts.insert(0, parts.pop())
    if form_parts:
        form = ' '.join(FORMS[p] for p in form_parts)
        species = ' '.join(p.capitalize() for p in parts)
    else:
        form = 'normal'
        species = species_name or ' '.join(p.capitalize() for p in parts)
    return species, form


def fetch(fmt_id):
    _name, cp, path = FORMATS[fmt_id]
    url = 'https://pvpoke.com/data/rankings/%s/overall/rankings-%d.json' % (path, cp)
    # PvPoke rejects Python's default user-agent with a 403.
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.load(resp)


def curate(data):
    seen = set()
    rows = []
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


def build_all():
    """Fetch and curate every format. Returns {format_id: rows}."""
    out = {}
    for fmt_id in FORMATS:
        try:
            out[fmt_id] = curate(fetch(fmt_id))
        except Exception as e:
            print('  SKIP %s (%s)' % (fmt_id, e))
    return out


def main():
    out = build_all()
    blob = json.dumps(out, separators=(',', ':'))
    with open('/opt/data/pvp-builds/curated.json', 'w') as f:
        f.write(blob)

    for fmt_id, rows in out.items():
        print('%-14s %3d rows' % (fmt_id, len(rows)))
    print('\nformats: %d   bundled: %d bytes (~%d KB)'
          % (len(out), len(blob), len(blob) // 1024))


if __name__ == '__main__':
    main()
