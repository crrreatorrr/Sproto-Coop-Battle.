#!/usr/bin/env python3
"""Import complete, pixel-exact Sproto Fighter bodies into Coop's lazy native pages.

Pass a read-only Fighter checkout or unpacked source tree, a group JSON array of
fighter ids or {id,name,color} entries, and an import staging directory. Only
the named fighters are written. The shared roster and simulation are untouched.
"""
import argparse
import hashlib
import importlib.util
import json
import math
import re
import os
import shutil
import tempfile
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
SOURCE_REVISION = '8c3b136179ddb4cf404ebc26d8486262235863da'
POSE_ATLAS_SHA256 = '31c9de7202a058731b26689cc97fa020522115c3940ddb6c3d1eab0f47b5532a'
PAGE_LIMIT = 704
FOOT = (64, 108)
spec = importlib.util.spec_from_file_location('coop_playables', ROOT / 'tools/import-playable-roster.py')
coop = importlib.util.module_from_spec(spec)
spec.loader.exec_module(coop)


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n')


def slot_table(cfg):
    slots = []
    clips = {}

    def append(group, entries, regs):
        for index, entry in enumerate(entries):
            slot = {'url': entry} if isinstance(entry, str) else entry
            slots.append((slot, regs[index], group, index))

    assert len(cfg['frames']) == len(coop.POSE_NAMES)
    append('poses', cfg['frames'], [cfg.get('poseRegistration', {}).get(n, {}) for n in coop.POSE_NAMES])
    # Coop uses eight walk slots: a four-frame authored walk holds each frame twice.
    walk = cfg.get('walkFrames') or cfg['frames'][2:6]
    if len(walk) not in (4, 8):
        raise ValueError(f'Unsupported number of source walk frames: {len(walk)}')
    for i in range(8):
        j = i * len(walk) // 8
        entry = walk[j]
        reg = cfg.get('walkRegistration', {}) if cfg.get('walkFrames') else slots[2+j][1]
        slots.append(({'url': entry} if isinstance(entry, str) else entry, reg, 'walk', j))
    for name, entries in cfg.get('clips', {}).items():
        if entries:
            clips[name] = [len(slots), len(entries)]
            append(name, entries, [cfg.get('clipRegistration', {}).get(name, {})] * len(entries))
    return slots, clips


def trim_source(source, url):
    with Image.open(source / 'public' / url.lstrip('/')) as image:
        rgba = image.convert('RGBA')
    box = rgba.getchannel('A').getbbox()
    # Fully transparent cels are intentional in entrances, assist exits and deaths.
    bounds = box or (0, 0, 1, 1)
    tile = rgba.crop(bounds)
    return tile, bounds[:2], rgba.size, box is None


def pack_pages(tiles, out):
    """Pack original RGBA tiles with a one-pixel gutter, then verify each decoded region."""
    locations = {}
    pages = []
    rows = []
    for url in sorted(tiles, key=lambda u: (-tiles[u][0].height, -tiles[u][0].width, u)):
        frame = tiles[url][0]
        w, h = frame.size
        if max(w, h) > PAGE_LIMIT:
            raise ValueError(f'{url}: {frame.size} exceeds the native page bound')
        shelf = next((r for r in rows if h <= r[3] and r[1] + w <= PAGE_LIMIT), None)
        if shelf is None:
            page = next((i for i, last_y in enumerate(pages) if last_y + h <= PAGE_LIMIT), len(pages))
            if page == len(pages):
                pages.append(0)
            shelf = [page, 0, pages[page], h]
            rows.append(shelf)
            pages[page] += h + 1
        page, x, y, _ = shelf
        locations[url] = [page, x, y, w, h]
        shelf[1] += w + 1

    names = []
    for page in range(len(pages)):
        cells = [(url, loc[1:]) for url, loc in locations.items() if loc[0] == page]
        width = max(x+w for _, (x,y,w,h) in cells)
        height = max(y+h for _, (x,y,w,h) in cells)
        sheet = Image.new('RGBA', (width, height))
        for url, (x, y, _, _) in cells:
            sheet.paste(tiles[url][0], (x, y))
        name = f'native-{page}.webp'
        sheet.save(out / name, format='WEBP', lossless=True, quality=70, exact=True, method=2)
        if (out / name).stat().st_size > 1024 * 1024:
            raise ValueError(f'{name} exceeds the encoded page budget')
        with Image.open(out / name) as stored:
            image = stored.convert('RGBA')
            for url, (x,y,w,h) in cells:
                if image.crop((x,y,x+w,y+h)).tobytes() != tiles[url][0].tobytes():
                    raise ValueError(f'Changed native pixels: {url}')
        names.append(name)
    return names, locations


def fallback_layout(compact, count):
    """Use two banks of eight columns for actors with longer source timelines."""
    if count <= 128:
        return compact
    result = Image.new('RGBA', (16*64, math.ceil(count/16)*64))
    for index in range(count):
        x, y = index%8*64, index//8*64
        result.paste(compact.crop((x,y,x+64,y+64)), (index%16*64,index//16*64))
    return result


def attributes(source, ids):
    text = (source / 'src/sim/roster.ts').read_text()
    _, metadata, _ = coop.shadow.roster(text)
    result = {}
    for fid in ids:
        match = re.search(r'^\s*["\']?' + re.escape(fid) + r'["\']?\s*:\s*\{([^}]+)\}', text, re.M)
        color = re.search(r'["\']?color["\']?\s*:\s*["\'](#[a-fA-F0-9]{6})', match.group(1)) if match else None
        result[fid] = {'name': metadata[fid]['name'], 'color':color.group(1) if color else '#888888'}
    return result


def write_body(source, source_id, fighter_id, cfg, meta, revision, dest, staging):
    out, stage = dest / fighter_id, staging / fighter_id
    out.mkdir(parents=True, exist_ok=True)
    stage.mkdir(parents=True, exist_ok=True)
    slots, clips = slot_table(cfg)
    urls = dict.fromkeys(entry['url'] for entry, *rest in slots)
    tiles = {url: trim_source(source, url) for url in urls}
    pages, locations = pack_pages(tiles, out)

    facing = cfg.get('facing', 1)
    guard = tiles[slots[0][0]['url']][0]
    solid = coop.alpha_box(guard) or guard.getchannel('A').getbbox()
    if not solid:
        raise ValueError(f'{source_id} has a transparent guard')
    # Coop's original 64px fallback guard occupies up to 34px high / 39px wide.
    # One fixed scale per fighter preserves the source motion in every clip.
    guard_cal = slots[0][1].get('pixelScale', 1)
    scale = min(68 / (solid[3]-solid[1]), 78 / (solid[2]-solid[0])) / guard_cal
    fallback = Image.new('RGBA', (8 * 64, math.ceil(len(slots)/8) * 64))
    frames, hands, source_slots, blanks = [], [], [], []
    for index, (entry, registration, group, pos) in enumerate(slots):
        url = entry['url']
        tile, (left, top), size, blank = tiles[url]
        if size != (entry.get('width', cfg['width']), entry.get('height', cfg['height'])):
            raise ValueError(f'{url}: source dimensions disagree with manifest')
        ax, ay = entry.get('anchor', cfg['anchor'])
        ox, oy = registration.get('anchorOffset', (0, 0))
        multiplier = scale * registration.get('pixelScale', 1)
        x = FOOT[0] + (left - ax - ox) * multiplier
        y = FOOT[1] + (top - ay - oy) * multiplier
        w, h = tile.width * multiplier, tile.height * multiplier
        frames.append(locations[url] + [round(n,5) for n in (x,y,w,h)])
        cell = Image.new('RGBA', (64,64))
        offset = ((128-x-w if facing == -1 else x),y)
        compact = tile.resize((max(1,round(w/2)),max(1,round(h/2))), Image.Resampling.NEAREST)
        if facing == -1:
            compact = ImageOps.mirror(compact)
        cell.alpha_composite(compact, (round(offset[0]/2),round(offset[1]/2)))
        fallback.paste(cell, (index%8*64,index//8*64))
        box = coop.alpha_box(cell)
        if index == 0:
            if not box:
                raise ValueError(f'{source_id}: compact guard is outside the cell')
            guard_box = [2*n for n in box]
            idle_hand = coop.grip(cell)
        hands.append(coop.grip(cell) if box else idle_hand)
        if blank:
            blanks.append(index)
        source_slots.append([group,pos,url])
    # The low-resolution fallback uses the same palette treatment as legacy Coop.
    # Native pages above always retain the complete source color and alpha.
    compact = fallback.quantize(colors=240, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    fallback_layout(compact.convert('RGBA'), len(slots)).save(
        out / 'atlas.webp', format='WEBP', lossless=True, quality=100, method=6, exact=True)
    native = {'facing':facing, 'pages':pages, 'frames':frames, 'hands':hands, 'clips':clips}
    if source_id == 'sproto1601':
        # This fighter's identity projectile uses the authored cast release.
        native['rangedClip'] = 'cast'
    write_json(out / 'native.json', native)
    entry = {
        'id':fighter_id, 'name':meta['name'], 'color':meta['color'], 'cell':64, 'native':True, 'nativePages':len(pages),
        'foot':list(FOOT), 'box':guard_box, 'hands':[idle_hand],
    }
    write_json(stage / 'entry.json', entry)
    portrait = source / 'public/portraits/thumb' / (source_id+'.webp')
    with Image.open(portrait) as original:
        original.convert('RGBA').save(stage / 'portrait.png')
    write_json(stage / 'info.json', {
        'id':fighter_id, 'sourceId':source_id, 'sourceRevision':revision,
        'count':len(frames), 'nativePixelsVerified':True,'clips':clips,'walkCount':len(cfg.get('walkFrames') or cfg['frames'][2:6]),
        'pages':pages,'blankFrames':blanks,'sourceSlots':source_slots,
        'portrait':str(portrait.relative_to(source)), 'portraitSHA256':hashlib.sha256(portrait.read_bytes()).hexdigest(),
    })
    return len(frames), len(pages), len(blanks)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, required=True)
    parser.add_argument('--group', type=Path, required=True)
    parser.add_argument('--staging', type=Path, required=True)
    parser.add_argument('--revision', default=SOURCE_REVISION)
    parser.add_argument('--destination', type=Path, default=ROOT/'public/assets/fighters')
    args = parser.parse_args()
    raw = json.loads(args.group.read_text())
    group = [(dict(id=row) if isinstance(row,str) else row) for row in raw]
    group = [row for row in group if not row.get('paired')]
    manifest = (args.source / 'public/fighters/pose-atlas.json').read_bytes()
    if args.revision == SOURCE_REVISION and hashlib.sha256(manifest).hexdigest() != POSE_ATLAS_SHA256:
        raise ValueError('Source pose manifest does not match the pinned Sproto Fighter revision')
    configs = json.loads(manifest)['fighters']
    ids = [row.get('sourceId',row['id']) for row in group]
    missing = [id_ for id_, row in zip(ids, group) if not (row.get('name') and row.get('color'))]
    metadata = attributes(args.source, missing) if missing else {}
    args.destination.mkdir(parents=True, exist_ok=True)
    args.staging.mkdir(parents=True, exist_ok=True)
    entries = args.staging.parent / 'entries'
    entries.mkdir(exist_ok=True)
    for row, source_id in zip(group, ids):
        # Ak Tree may use a fresh Coop slot id while preserving its exact upstream art.
        fid = row['id']
        if not re.fullmatch(r'[a-z0-9_-]+', fid):
            raise ValueError(f'Invalid fighter id {fid!r}')
        with tempfile.TemporaryDirectory(dir=args.destination.parent) as temporary:
            temp = Path(temporary)
            details = write_body(args.source, source_id, fid, configs[source_id], {**metadata.get(source_id, {}), **row},
                                 args.revision, temp/'fighters', temp/'metadata')
            generated = temp/'fighters'/fid
            target = args.destination/fid
            if not target.exists():
                generated.rename(target)
            else:
                # Only replace this tool's files. Publish the index after every
                # referenced page is ready; remove obsolete pages from an older run.
                pages = list(generated.glob('native-*.webp'))
                new_names = {page.name for page in pages}
                for item in [*pages, generated/'atlas.webp', generated/'native.json']:
                    os.replace(item, target/item.name)
                for page in target.glob('native-*.webp'):
                    if page.name not in new_names:
                        page.unlink()
            stage = args.staging/fid
            stage.mkdir(exist_ok=True)
            for item in (temp/'metadata'/fid).iterdir():
                shutil.copyfile(item, stage/item.name)
            shutil.copyfile(stage/'entry.json', entries/(fid+'.json'))
        print(f'{fid}: {details[0]} cels, {details[1]} native pages, {details[2]} blank holds', flush=True)


if __name__ == '__main__':
    main()
