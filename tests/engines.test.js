import test from 'node:test';
import assert from 'node:assert/strict';
import { engineArt, engineNozzles, engineWorldPoint, engineMotion, updateEngines } from '../src/graphics/engines.js?v=9.6.1';
const u={id:'A1',type:'fighter',x:0,y:0,k:1,angle:0,hp:1};
test('HD engine positions match the crop boundary and dreadnought has three main nozzles',()=>{
 for(const t of ['fighter','flagship','frigate','dread']){
  const a=engineArt(t,'allied'),n=engineNozzles(t,'allied');
  assert.equal(n.length,t==='dread'?3:2);assert.ok(n.every(([x])=>x===a.left+a.width*a.cut));
 }
 assert.equal(engineArt('flagship','hostile'),null);
});
test('engine thrust increases with forward movement and eases back at rest',()=>{
 const idle=engineMotion(u,null,0);const moving=engineMotion({...u,x:15},{...u,...idle},.1);
 assert.ok(moving.throttle>idle.throttle);
 const rest=engineMotion({...u,x:15},{...u,x:15,...moving},.1);
 assert.ok(rest.throttle<moving.throttle);
});
test('turning and strafing trigger directional thrusters, including wraparound',()=>{
 const old={...u,angle:Math.PI-.02,...engineMotion(u,null,0)};
 const next=engineMotion({...u,angle:-Math.PI+.02,y:5},old,.1);
 assert.ok(next.turn>0&&next.turn<.2);assert.ok(next.lateral<0);
});
test('world-space nozzle locations rotate and scale with hull',()=>{
 const p=engineWorldPoint({...u,x:10,y:20,k:2,angle:Math.PI/2},-5,2);
 assert.ok(Math.abs(p.x-6)<1e-9&&Math.abs(p.y-10)<1e-9);
});
test('trail history is bounded, independent of later turns, disabled in calm and cleared on death or frame gap',()=>{
 const h=new Map();let ship={...u};updateEngines([ship],h,0,0,'high',0);
 for(let i=1;i<=30;i++){ship={...u,x:i*8};updateEngines([ship],h,i*.07,.07,'high',0);}
 assert.ok(ship.engine.samples.length>1&&ship.engine.samples.length<=12);
 const last=ship.engine.samples.at(-1).points[0];
 ship={...ship,angle:1};updateEngines([ship],h,2.13,.03,'high',0);
 assert.deepEqual(ship.engine.samples.at(-1).points[0],last);
 updateEngines([ship],h,3,.87,'high',0);assert.equal(ship.engine.samples.length,0);
 updateEngines([ship],h,3.1,.1,'calm',0);assert.equal(ship.engine.samples.length,0);
 updateEngines([{...ship,hp:0}],h,3.2,.1,'high',0);assert.equal(h.size,0);
});
