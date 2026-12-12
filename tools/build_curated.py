"""Build a curated PvP checklist from PvPoke's live rankings.

Takes the top 100 ranked entries per league, deduplicates by species+form (PvPoke
lists the same Pokemon several times with different movesets), and writes a compact
JSON file the app bundles.

speciesId shapes seen: 'azumarill', 'quagsire_shadow', 'zygarde_complete',
'zacian_crowned_sword', 'palkia_origin', 'kyurem_white'.

Re-run to refresh the meta:  python3 tools/build_curated.py
"""
import json
import urllib.request

LEAGUES = {'great': 1500, 'ultra': 2500, 'master': 10000}
TOP_N = 100

# speciesId suffixes that mean a FORM, not a moveset. Anything else after the
# species is left attached (defensive: unknown suffixes stay on the species).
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
}


def split_species(species_id, species_name):
    """Return (species, form). PvPoke gives a display name and a snake-case id."""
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


def fetch(cp):
    url = 'https://pvpoke.com/data/rankings/all/overall/rankings-%d.json' % cp
    # PvPoke rejects Python's default user-agent with a 403; a browser-ish one works.
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.load(resp)


def main():
    out = {}
    for league, cp in LEAGUES.items():
        data = fetch(cp)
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
        out[league] = rows
        print('%s: %d curated from %d ranked entries' % (league, len(rows), len(data)))

    blob = json.dumps(out, separators=(',', ':'))
    with open('/opt/data/pvp-builds/curated.json', 'w') as f:
        f.write(blob)
    print('\nbundled size: %d bytes (~%d KB)' % (len(blob), len(blob) // 1024))

    print('\nsample forms:')
    for league in LEAGUES:
        odd = [r for r in out[league] if r['form'] != 'normal'][:4]
        label = ', '.join('%s (%s)' % (r['species'], r['form']) for r in odd)
        print('  %s: %s' % (league, label or 'none in top rows'))


if __name__ == '__main__':
    main()
