// Both members share one simulation seat, with snapshot-deterministic art and contacts.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
global.window = global;
global.document = {createElement() {
  const g = new Proxy({}, {get:(target,key) => target[key] || (()=>{})});
  return {getContext:()=>g};
}};
require('../public/js/manifest');
global.Sim = require('../public/js/sim');
require('../public/js/asset-loader');
require('../public/js/render');
require('../public/js/render-fx');

let teams = 0, contacts = 0;
for (const [fid,f] of MANIFEST.fighters.entries()) {
  if (!f.paired) continue;
  const metadata = JSON.parse(fs.readFileSync(path.join(__dirname,'../public/assets/fighters',f.id,'native.json')));
  const {pair} = metadata;
  const scale = Render.fighterScale;
  teams++;
  for (const [w,weapon] of Sim.WEAPONS.entries()) {
    for (const fc of [-1,1]) {
      const actor = {f:fid,fc,w,cl:weapon.classId,st:'attack',t:weapon.startup+1};
      for (const cb of [1,2]) {
        actor.cb = cb;
        const members = RenderFx.pairLayout(actor,weapon,metadata);
        const front = members[1], back = members[0];
        const action = cb === 1 ? 'jab' : 'heavy';
        assert.equal(front.i,cb-1,f.id+' '+weapon.id+' leading attacker');
        assert.equal(front.active,true);
        assert.equal(back.active,false);
        assert.ok(front.floor>back.floor && front.x>back.x,f.id+' '+weapon.id+' overlap hides the attacker');
        assert.equal(front.pose,pair[front.i].actions[action][pair[front.i].contact[action]]);
        assert.deepEqual(front.hand,metadata.hands[front.pose]);
        assert.equal(front.P.phase,2);
        assert.equal(front.P.ang,0);
        if (weapon.id === 'scimitar') {
          // The source cell reaches x=62 in a centred 64px square at phase two.
          const tip = front.x + scale*(front.hand[0]-3-f.foot[0]) + 30;
          assert.ok(Math.abs(tip*fc-weapon.reach*fc)<.01,f.id+' painted edge misses the collision boundary');
        }
        contacts++;
      }
      if (weapon.classId === 'fighter') continue;
      const timing = Sim.classMoveTiming(weapon.classId,w,false);
      const st = weapon.classId === 'ranged' ? 'shoot' : 'cast';
      const casting = RenderFx.pairLayout({...actor,st,t:timing.windup},weapon,metadata);
      const leader = casting.find(b=>b.i===0), action=st==='shoot'?'ranged':'cast';
      for (const member of casting) {
        const cues = pair[member.i];
        assert.equal(member.pose,cues.actions[action][cues.contact[action]]);
      }
      assert.ok(Math.abs(leader.x + scale*(leader.hand[0]-f.foot[0])-12)<.01,'cast origin X');
      assert.ok(Math.abs(leader.floor+leader.lift+scale*(leader.hand[1]-f.foot[1])+24)<.01,'cast origin Y');
    }
  }
  if (f.id === 'solanadelray-duo') {
    const game=Sim.create(Array.from({length:4},(_,i)=>({fid,weapon:0,ctrl:i===0?'local':i===1?'remote':Sim.EMPTY})),12,1);
    game.stage.waves=[];
    Object.assign(game.players[0],{st:'down',hp:0,t:0,downT:Sim.DOWN_TICKS,revive:0});
    game.players[1].x=game.players[0].x+140;
    for (let tick=0;tick<90;tick++) Sim.step(game);
    const snapshot=Sim.snapshot(game).players[0];
    assert.equal(snapshot.st,'down');
    assert.equal(snapshot.dt,Sim.DOWN_TICKS-90);
    for (const fc of [-1,1]) for (const b of RenderFx.pairLayout({...snapshot,fc},Sim.WEAPONS[0],metadata)) {
      assert.equal(b.pose,pair[b.i].actions.defeat[2],'approved held reaction, source pose 20');
      assert.equal(b.P.bodyAngle,b.i ? -.84 : .84);
    }
  } else {
    const actor={f:fid,fc:1,cl:'fighter',w:0,st:'down',t:60,dt:Sim.DOWN_TICKS-60};
    for (const b of RenderFx.pairLayout(actor,Sim.WEAPONS[0],metadata)) assert.equal(b.P.bodyAngle,undefined);
  }
  for (const st of ['idle','walk','attack','dash','jump','knock','hit','down','dead','special','block','grab','throw','slam','launch','cast','heal']) {
    const actor = {f:fid,cl:'healer',w:Sim.weaponChoices('healer',1)[0],fc:1,cb:2,t:12,z:6,st};
    for (const data of [metadata,null]) {
      const bodies = RenderFx.pairLayout(actor,Sim.WEAPONS[actor.w],data);
      assert.equal(bodies.length,2);
      for (const b of bodies) {
        assert.ok([b.x,b.floor,b.lift,b.P.ang,...b.hand].every(Number.isFinite));
        assert.ok(b.compact>=40*b.i && b.compact<40*b.i+40);
        if (data) assert.ok(b.pose>=pair[b.i].start && b.pose<pair[b.i].start+pair[b.i].count);
      }
    }
  }
}
assert.equal(teams,20);
console.log('Paired fighters passed:',teams,'teams and',contacts,'equipped contacts across both directions');
