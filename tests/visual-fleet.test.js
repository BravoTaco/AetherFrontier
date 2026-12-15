import test from 'node:test';
import assert from 'node:assert/strict';
import { expandVisualMission, visualFleetCount, visualCraftId, expandVisualEvents, visualFormationLayout } from '../src/graphics/visual-fleet.js?v=9.6.0';
import { position } from '../src/graphics/movement.js?v=9.6.0';
import { s, resetState } from '../src/state.js?v=9.6.0';
import { startBattle } from '../src/combat.js?v=9.6.0';
import { advance } from '../src/simulation.js?v=9.6.0';
const start=100000;
const setup=()=>{resetState();Object.assign(s,{fighter:20,frigate:15,dread:15,research:18,sector:29,highest:29});startBattle(start);return s.mission;};
globalThis.document={getElementById:()=>({textContent:''})};
test('each formation triples except the unique flagship; combat state and IDs remain intact',()=>{
 const m=setup(),before=JSON.stringify(m),v=expandVisualMission(m);
 assert.equal(v.allies.length,91);assert.equal(v.enemies.length,84);assert.equal(visualFleetCount(m.allies),91);
 assert.equal(v.allies.filter(u=>u.type==='flagship').length,1);
 const all=[...v.allies,...v.enemies];assert.equal(new Set(all.map(u=>u.id)).size,all.length);
 for(const u of all){const parent=[...m.allies,...m.enemies].find(x=>x.id===u.formationId);assert.equal(u.hp,parent.hp);assert.equal(u.shield,parent.shield);assert.equal(u.id,visualCraftId(parent.id,u.visualSlot));}
 assert.equal(JSON.stringify(m),before);
});
test('all three graphics settings keep distinct valid positions and arrival/departure timing',()=>{
 const m=setup(),v=expandVisualMission(m);
 for(const quality of ['high','low','calm']){
  const f=v.allies.filter(u=>u.formationId===m.allies[1].id);
  const p=f.map(u=>position(u,v,2.2,quality));
  assert.equal(new Set(p.map(u=>`${u.x},${u.y}`)).size,3);
  assert.ok(p.every(u=>Number.isFinite(u.x)&&Number.isFinite(u.y)&&u.k>0&&!u.transit));
  assert.ok(f.every(u=>position(u,v,0,quality).transit.alpha===0));
 }
});
test('replicas mirror destruction state and freeze on independent flight paths',()=>{
 const m=setup(),parent=m.allies[1];parent.hp=0;parent.dead=start+3000;
 const v=expandVisualMission(m),f=v.allies.filter(u=>u.formationId===parent.id);
 assert.equal(f.length,3);assert.ok(f.every(u=>u.hp===0&&u.dead===parent.dead));
 for(const u of f){const a=position(u,v,3,'high'),b=position(u,v,8,'high');assert.equal(a.x,b.x);assert.equal(a.y,b.y);}
});
test('visual projectiles have stable unique origins and corresponding target replicas; no extra damage events in simulation',()=>{
 const m=setup(),v=expandVisualMission(m),map=Object.fromEntries([...v.allies,...v.enemies].map(u=>[u.id,u]));
 const e={a:m.allies[1].id,b:m.enemies[0].id,kind:'fighter',at:start,due:start+500,flight:true};
 const impact={a:e.a,b:e.b,kind:'impact',at:e.due,shield:true,shieldBroken:true,shieldSource:e.a,breakSource:e.a};
 const events=[e,impact],before=JSON.stringify(events),a=expandVisualEvents(events,map),b=expandVisualEvents(events,map);
 assert.equal(a.flights.length,2);assert.equal(a.impacts.length,2);
 for(let i=0;i<2;i++){const q=a.flights[i],h=a.impacts[i];assert.equal(q,b.flights[i]);assert.equal(q.a,visualCraftId(e.a,i+1));assert.equal(q.b,visualCraftId(e.b,i+1));assert.equal(h.b,q.b);assert.equal(h.shieldSource,q.a);assert.equal(h.breakSource,q.a);assert.ok(q.visualOnly&&h.visualOnly);}
 assert.equal(JSON.stringify(events),before);
 const flagship={...e,a:'A0'};assert.equal(expandVisualEvents([flagship],map).flights.length,0);
});
test('visual rendering preparation does not change combat results or saves',()=>{
 setup();advance(start,start+60000);const expected=JSON.stringify(s);
 const m=setup();const v=expandVisualMission(m);const map=Object.fromEntries([...v.allies,...v.enemies].map(u=>[u.id,u]));expandVisualEvents(m.events,map);
 for(const u of [...v.allies,...v.enemies])position(u,v,2,'high');
 advance(start,start+60000);assert.equal(JSON.stringify({...s,last:0}),JSON.stringify({...JSON.parse(expected),last:0}));
});
test('formation layout spreads dense units without overflowing the vertical field',()=>{
 for(const [type,n] of [['fighter',48],['frigate',30],['dread',21]]){
  const p=Array.from({length:n},(_,i)=>visualFormationLayout(type,i,n,187));
  assert.equal(new Set(p.map(u=>`${u.x},${u.y}`)).size,n);assert.ok(p.every(u=>u.y>=20&&u.y<=300&&u.scale>0));
 }
});
