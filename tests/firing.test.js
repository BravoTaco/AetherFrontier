import test from 'node:test';
import assert from 'node:assert/strict';
import { scheduleOpeningFire, startBattle, stepBattle } from '../src/combat.js?v=9.6.1';
import { s, resetState } from '../src/state.js?v=9.6.1';
import { STEP } from '../src/config.js?v=9.6.1';
import { expandVisualMission, expandVisualEvents, visualLaunchTime } from '../src/graphics/visual-fleet.js?v=9.6.1';
const start=100000;
const setup=()=>{resetState();Object.assign(s,{fighter:20,frigate:15,dread:15,research:18,sector:29,highest:29});startBattle(start);return s.mission;};
globalThis.document={getElementById:()=>({textContent:''})};
test('both heavy fleets distribute opening shots over full cooldowns with no shot during arrival',()=>{
 const m=setup();
 for(const side of [m.allies,m.enemies])for(const [type,slots] of [['frigate',4],['dread',6]]){
  const units=side.filter(u=>u.type===type);
  assert.equal(new Set(units.map(u=>u.next)).size,Math.min(slots,units.length));
  assert.ok(units.every(u=>u.next>=start+1000&&u.next<start+1000+u.cd&&(u.next-start)%STEP===0));
  const counts=Array.from({length:slots},(_,i)=>units.filter(u=>u.next===start+1000+i*STEP).length);
  assert.ok(Math.max(...counts)-Math.min(...counts)<=1);
 }
 assert.ok(m.allies.filter(u=>['flagship','fighter'].includes(u.type)).every(u=>u.next===start+1000+(Number(u.id.slice(1))%3)*STEP));
});
test('heavy ships retain their actual reload interval after staggered opening',()=>{
 const m=setup();const u=m.allies.find(u=>u.type==='dread');const opening=u.next,damage=u.damage,cd=u.cd;
 // Make ships durable enough to inspect several shots without combat ending.
 for(const a of [...m.allies,...m.enemies]){a.hp=a.maxHp*=1000;a.shield=a.maxShield*=1000;}
 const times=[];
 for(let at=start+STEP;at<=opening+cd*2;at+=STEP){m.next=at;stepBattle(m,at);if(m.events.some(e=>e.flight&&e.a===u.id&&e.at===at))times.push(at);}
 assert.deepEqual(times,[opening,opening+cd,opening+cd*2]);assert.equal(u.damage,damage);assert.equal(u.cd,cd);
});
test('all three heavy visual shots have distinct stable launch times and the same impact deadline',()=>{
 const m=setup(),v=expandVisualMission(m),map=Object.fromEntries([...v.allies,...v.enemies].map(u=>[u.id,u]));
 for(const side of [m.allies,m.enemies])for(const type of ['frigate','dread']){
  const a=side.find(u=>u.type===type),b=(side===m.allies?m.enemies:m.allies)[1];
  const e={a:a.id,b:b.id,kind:type,at:start+2000,due:start+2500,flight:true,amount:123};
  const before=JSON.stringify(e),x=expandVisualEvents([e],map),y=expandVisualEvents([e],map),shots=[...x.primaryFlights,...x.flights];
  assert.equal(shots.length,3);assert.equal(new Set(shots.map(e=>e.at)).size,3);
  shots.forEach((q,i)=>{assert.equal(q,[...y.primaryFlights,...y.flights][i]);assert.equal(q.due,e.due);assert.ok(q.at>=e.at&&q.at<e.at+320);assert.equal(q.visualOnly,i>0);});
  assert.equal(JSON.stringify(e),before);
 }
});
test('visual stagger is spread across formations; light weapons and barrage are unchanged',()=>{
 const m=setup(),at=start+2000,e={at,due:at+500,kind:'dread'};
 const starts=m.allies.filter(u=>u.type==='dread').map(u=>visualLaunchTime(e,u,0));
 assert.ok(new Set(starts).size>=4);
 const f=m.allies.find(u=>u.type==='fighter');assert.equal(visualLaunchTime(e,f,2),at);
 assert.equal(visualLaunchTime({...e,kind:'barrage'},m.allies.find(u=>u.type==='dread'),2),at);
});
