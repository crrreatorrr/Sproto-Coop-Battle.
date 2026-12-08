#!/usr/bin/env python3
"""Pack each Sproto Fighter pair as one Coop team with two independent body banks.

python3 tools/import-paired-fighters.py --source ../native-source --staging ../twins
The source checkout is read-only. Each team's two cropped RGBA banks are packed
losslessly. The small fallback has the original 40 shared pose slots per body.
"""
import argparse
import hashlib
import importlib.util
import json
import os
import re
import tempfile
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('native', ROOT / 'tools/import-native-fighters.py')
native = importlib.util.module_from_spec(spec)
spec.loader.exec_module(native)
SOLANA = json.loads((ROOT/'tools/solana-duo-registration.json').read_bytes())
CLASSIC = {'idle':[0,1], 'jab':[11,12,12,13], 'heavy':[13,15,15,12,26,13],
           'cast':[29,27,30,13], 'special':[7,11,12,13,15,29,30,13],
           'recoil':[0,24,24,7,0], 'defeat':[24,7,20,20,7,0]}
FALLBACKS = {'heavy':[11,12,13,14,15,16,17,18,19,29,30], 'airKick':[8,9,22,23],
             'dash':[2,3,4,5,6], 'jump':[7,8,9,10], 'cast':[11,12,13,26,27,29,30],
             'special':[0,7,11,12,13,15,25,26,29,30,31], 'ranged':[11,12,13,26,27,29,30],
             'recoil':[0,7,10,24,25], 'death':[7,10,20,21,24], 'defeat':[7,10,20,21,24]}


def image_at(source, url):
    with Image.open(source/'public'/url.lstrip('/')) as image:
        return image.convert('RGBA')


def approved_reaction(body, guard, side, index):
    def mask(image, slot):
        edge = [tuple(point) for point in SOLANA['jaw'][side][str(slot)]]
        polygon = [(edge[0][0],0),(edge[-1][0],0),*reversed(edge)]
        region = Image.new('L',image.size)
        ImageDraw.Draw(region).polygon(polygon,fill=255)
        return region
    corrected = body.copy()
    corrected.paste((0,0,0,0),(0,0,*body.size),mask(body,index))
    head = guard.copy()
    head.putalpha(ImageChops.multiply(head.getchannel('A'),mask(guard,0)))
    corrected.alpha_composite(head,tuple(SOLANA['placement'][side][str(index)]))
    return corrected


def prepare_body(source, cfg, fid, side, source_id, tiles):
    slots, clips = native.slot_table(cfg)
    for entry, *_ in slots:
        url = entry['url']
        if url not in tiles:
            tiles[url] = native.trim_source(source, url)
    changes = {}
    if source_id == 'solanadelray':
        guard = image_at(source,slots[0][0]['url'])
        for pose in (7,20,24):
            entry, reg, _, _ = slots[pose]
            url = entry['url']
            revised = approved_reaction(image_at(source,url),guard,side,pose)
            bbox = revised.getchannel('A').getbbox()
            alias = url+'#approved-guard-head'
            tiles[alias] = (revised.crop(bbox),bbox[:2],revised.size,False)
            changes[pose] = len(slots)
            slots.append(({**entry,'url':alias},reg,'guardHead',pose))
    return {'id':fid,'cfg':cfg,'slots':slots,'clips':clips,'changes':changes}


def pack_unique(tiles, out):
    # A repeated reference and equal pixels from separately named exported frames
    # share one page region. Their anchors and clip timings remain independent.
    content, representatives, aliases = {}, {}, {}
    for url,(tile,*_) in tiles.items():
        key = (tile.size,hashlib.sha256(tile.tobytes()).digest())
        if key not in content:
            content[key] = url
            representatives[url] = tiles[url]
        aliases[url] = content[key]
    pages, master = native.pack_pages(representatives,out)
    return pages, {url:master[alias] for url,alias in aliases.items()}, len(representatives)


def visual_scale(cfg):
    return cfg['scale'] * cfg.get('visualScale',1)


def formation_scale(bodies, tiles):
    limits = []
    for body in bodies:
        entry, reg, _, _ = body['slots'][0]
        guard = tiles[entry['url']][0]
        l,t,r,b = native.coop.alpha_box(guard)
        limits.append(min(68/(b-t),78/(r-l))/(visual_scale(body['cfg'])*reg.get('pixelScale',1)))
    return min(limits)


def compact_tile(tile, rect, facing):
    x,y,w,h = rect
    compact = tile.resize((max(1, round(w/2)),max(1, round(h/2))),Image.Resampling.NEAREST)
    if facing == -1:
        x = 128-x-w
        compact = ImageOps.mirror(compact)
    cell = Image.new('RGBA',(64,64))
    cell.alpha_composite(compact,(round(x/2),round(y/2)))
    return cell


def glove(cell, pose):
    # A jab ends at the outstretched fists; an uppercut ends above the brow.
    # Find the opaque glove center, keeping the handle inside the hand.
    bounds = native.coop.alpha_box(cell)
    if not bounds:
        return None
    l,t,r,b = bounds
    alpha = cell.getchannel('A')
    if pose == 15:
        points = [(x,y) for y in range(t,t+max(2,(b-t)//6))
                  for x in range(l+(r-l)//2,r) if alpha.getpixel((x,y))>=100]
        if points:
            lowest = min(y for _,y in points)
            tip = [(x,y) for x,y in points if y<lowest+3]
            return [round(2*sum(x for x,_ in tip)/len(tip)), round(2*sum(y for _,y in tip)/len(tip))]
    if pose in (12,26,30):
        points = [(x,y) for y in range(t+int((b-t)*.18),t+max(2,int((b-t)*.65)))
                  for x in range(r-1,max(l,r-5)-1,-1) if alpha.getpixel((x,y))>=100]
        if points:
            extent = max(x for x,_ in points)
            tip = [(x,y) for x,y in points if x>=extent-2]
            return [2*(extent-1),round(2*sum(y for _,y in tip)/len(tip))]
    return native.coop.grip(cell)


def difference(a,b):
    # Both thumbnails are composited against the same background, so hidden
    # RGB in transparent pixels cannot influence the fallback pose choice.
    stat = ImageChops.difference(a,b).histogram()
    return sum((i%256)*n for i,n in enumerate(stat))


def signature(cell):
    backdrop = Image.new('RGBA',cell.size,'#707070')
    backdrop.alpha_composite(cell)
    return backdrop.convert('RGB').resize((12,12),Image.Resampling.BOX)


def append_body(meta, b, side, team, tiles, locations, world_scale, compact):
    start = len(meta['frames'])
    cfg,slots = b['cfg'],b['slots']
    facing = cfg.get('facing',1)
    scale = world_scale*visual_scale(cfg)
    clips = {name:[start+first,count] for name,(first,count) in b['clips'].items()}
    actions = {name:[start+i for i in ids] for name,ids in CLASSIC.items()}
    actions['walk'] = list(range(start+32,start+40))
    contacts = {'jab':1,'heavy':3,'cast':2,'ranged':2,'special':4}
    is_solana = team['sourceId']=='solanadelray'
    if is_solana:
        for name in ('recoil','defeat'):
            actions[name] = [start+b['changes'].get(i,i) for i in CLASSIC[name]]
    else:
        for name in ('cast','special','recoil','defeat'):
            if name in clips:
                head,count = clips[name]
                actions[name] = list(range(head,head+count))
    if 'ranged' in clips and not is_solana:
        head,count = clips['ranged']
        actions['ranged'] = list(range(head,head+count))
        contacts['ranged'] = count//2
    else:
        actions['ranged'] = actions['cast']
    base_samples = []
    for i,(entry,reg,group,pose) in enumerate(slots):
        url = entry['url']
        tile,(left,top),size,_ = tiles[url]
        if size!=(entry.get('width',cfg['width']),entry.get('height',cfg['height'])):
            raise ValueError(f'{url}: original dimensions disagree with manifest')
        ax,ay = entry.get('anchor',cfg['anchor'])
        ox,oy = reg.get('anchorOffset',(0,0))
        multiplier = scale*reg.get('pixelScale',1)
        dx,dy = 64+(left-ax-ox)*multiplier,108+(top-ay-oy)*multiplier
        dw,dh = tile.width*multiplier,tile.height*multiplier
        rect = [round(n,5) for n in (dx,dy,dw,dh)]
        meta['frames'].append(locations[url]+rect)
        cell = compact_tile(tile,rect,facing)
        compact_slot = i
        if i<40:
            base_samples.append(signature(cell))
        elif group=='guardHead':
            compact_slot = pose
        else:
            sample = signature(cell)
            choices = FALLBACKS.get(group,range(40))
            compact_slot = min(choices,key=lambda j:difference(sample,base_samples[j]))
        compact_id = side*40+compact_slot
        meta['compactFrames'].append(compact_id)
        if i<40 or group=='guardHead':
            compact.paste(cell,(compact_id%8*64,compact_id//8*64))
        raw_grip = None
        if is_solana:
            if group in ('poses','guardHead'):
                raw_grip = SOLANA['pose_grips'][side].get(str(pose))
            elif group=='walk':
                raw_grip = SOLANA['walk_grips'][side][pose]
        if group=='poses' and pose==27 and not raw_grip:
            raw_grip = cfg.get('holdContact',{}).get('hand')
        if raw_grip:
            gx,gy = raw_grip
            hand = [round(64+(gx-ax-ox)*multiplier*facing,3),round(108+(gy-ay-oy)*multiplier,3)]
        else:
            hand = glove(cell,pose if group in ('poses','guardHead') else None) or meta['hands'][start]
        meta['hands'].append(hand)
        if i==0:
            guard_box = [2*v for v in native.coop.alpha_box(cell)]
    body = {'id':b['id'],'start':start,'count':len(slots),'compact':side*40,'facing':facing,'box':guard_box,
            'clips':clips,'actions':actions,'contact':contacts}
    meta['pair'].append(body)
    return body


def import_team(source, configs, formation, staging, destination, provenance, team):
    team_id = team['id']
    out = destination/team_id
    out.mkdir(parents=True,exist_ok=True)
    if len(team['bodies'])!=2 or len(set(team['bodies']))!=2:
        raise ValueError(f'Expected exactly two independently authored members: {team_id}')
    tiles = {}
    bodies = [prepare_body(source,configs[key],key,i,team['sourceId'],tiles) for i,key in enumerate(team['bodies'])]
    with tempfile.TemporaryDirectory(dir=destination.parent) as scratch:
        temp = Path(scratch)
        names,locations,unique = pack_unique(tiles,temp)
        scale = formation_scale(bodies, tiles)
        spacing = formation.get(team['sourceId'],144)
        meta = {'facing':1,'pages':names,'frames':[],'hands':[],'compactFrames':[],'pair':[],
                'spacing':round(scale*spacing,3)}
        compact = Image.new('RGBA',(512,640))
        for side,b in enumerate(bodies):
            append_body(meta,b,side,team,tiles,locations,scale,compact)
        lead,back = meta['pair']
        meta['clips'] = lead['clips']
        native.coop.save(compact,temp/'atlas.webp')
        native.write_json(temp/'native.json',meta)
        for fname in [*names,'atlas.webp','native.json']:
            os.replace(temp/fname,out/fname)
        for page in out.glob('native-*.webp'):
            if page.name not in names:
                page.unlink()
    entry = {**team,'cell':64,'paired':True,'native':True,'nativePages':len(names),'foot':[64,108],
             'box':lead['box'],'hands':[meta['hands'][lead['start']],meta['hands'][back['start']]]}
    native.write_json(staging/'entries'/(team_id+'.json'),entry)
    folder = staging/'bodies'/team_id
    folder.mkdir(parents=True,exist_ok=True)
    native.write_json(folder/'entry.json',entry)
    registration = [{'id':b['id'],'start':m['start'],'count':m['count'],'clips':m['clips'],
                     'correctedGuardFrames':{k:v+m['start'] for k,v in b['changes'].items()}}
                    for b,m in zip(bodies,meta['pair'])]
    native.write_json(provenance/(team_id+'.json'),{'id':team_id,'sourceId':team['sourceId'],'sourceRevision':native.SOURCE_REVISION,
        'poseConfig':'public/fighters/pose-atlas.json','sourceBodies':registration,'sourceFiles':sum('#' not in url for url in tiles),
        'distinctPixelRegions':unique,'pages':len(names),'nativeCels':len(meta['frames']),
        'guardRelativeScale':round(scale,9),'upstreamSpacing':spacing,'rgbaVerified':True})
    print(f"{team_id}: {len(meta['frames'])} cels, {unique} exact pixel regions, {len(names)} native pages",flush=True)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source',type=Path,required=True)
    parser.add_argument('--teams',type=Path,help='Optional ordered pair list. Defaults to paired rows in tools/native-roster.json.')
    parser.add_argument('--staging',type=Path,required=True)
    parser.add_argument('--destination',type=Path,default=ROOT/'public/assets/fighters')
    parser.add_argument('--provenance',type=Path,default=ROOT/'provenance/paired-fighters')
    args=parser.parse_args()
    blob=(args.source/'public/fighters/pose-atlas.json').read_bytes()
    if hashlib.sha256(blob).hexdigest()!=native.POSE_ATLAS_SHA256:
        raise ValueError('Use the pinned upstream native pose manifest')
    configs=json.loads(blob)['fighters']
    text=(args.source/'src/sim/roster.ts').read_text()
    spacing=dict(re.findall(r'"([a-z0-9]+)"\s*:\s*(\d+)', '\n'.join(line for line in text.splitlines()
                            if line.startswith(('export const BODY_SPACING:', 'Object.assign(BODY_SPACING,')))))
    spacing={key:int(value) for key,value in spacing.items()}
    for path in (args.destination,args.provenance,args.staging/'entries'):
        path.mkdir(exist_ok=True,parents=True)
    registry = args.teams or ROOT/'tools/native-roster.json'
    teams = json.loads(registry.read_bytes())
    if not args.teams:
        teams = [row for row in teams if row.get('paired')]
    if not teams or len({t['id'] for t in teams})!=len(teams):
        raise ValueError('Expected a nonempty roster of unique team ids')
    for row in teams:
        team = {key:row[key] for key in ('id','sourceId','name','color','bodies')}
        import_team(args.source,configs,spacing,args.staging,args.destination,args.provenance,team)


if __name__=='__main__':
    main()
