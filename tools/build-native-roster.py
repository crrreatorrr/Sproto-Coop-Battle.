#!/usr/bin/env python3
"""Refresh the native roster entries and paged select portraits after importing the bodies."""
import argparse
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_ROSTER = ROOT / 'tools/native-roster.json'
CELL = 28
COLUMNS = 8
PER_PAGE = 32


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, required=True, help='read-only Sproto Fighter checkout')
    parser.add_argument('--staging', type=Path, nargs='+', required=True, help='body staging directories for singles and pairs')
    parser.add_argument('--group', type=Path, default=DEFAULT_ROSTER, help='ordered full import list')
    args = parser.parse_args()
    fighters = json.loads(args.group.read_text())
    if len({f['id'] for f in fighters}) != len(fighters):
        raise ValueError('Duplicate Coop fighter ID')
    rows = []
    for start in range(0, len(fighters), PER_PAGE):
        sheet = Image.new('RGBA', (COLUMNS * CELL, PER_PAGE // COLUMNS * CELL))
        for i, fighter in enumerate(fighters[start:start + PER_PAGE]):
            fid = fighter['id']
            source_id = fighter.get('sourceId', fid)
            entries = [base / fid / 'entry.json' for base in args.staging if (base / fid / 'entry.json').is_file()]
            if len(entries) != 1:
                raise ValueError(f'{fid}: expected a single staged entry, found {len(entries)}')
            entry = json.loads(entries[0].read_text())
            if entry['id'] != fid or entry['name'] != fighter['name']:
                raise ValueError(f'{fid}: staged entry does not match roster')
            with Image.open(args.source / f'public/portraits/thumb/{source_id}.webp') as portrait:
                frame = portrait.convert('RGBA').resize((CELL, CELL), Image.Resampling.LANCZOS)
            sheet.paste(frame, (i % COLUMNS * CELL, i // COLUMNS * CELL))
            rows.append(dict(entry, sourceId=source_id))
        path = ROOT / f'public/assets/fighters/portraits-native-{start // PER_PAGE}.webp'
        sheet.save(path, lossless=True, exact=True, method=5)
    DEFAULT_ROSTER.write_text(json.dumps(rows, ensure_ascii=False, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    main()
