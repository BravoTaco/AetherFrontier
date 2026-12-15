import test from 'node:test';
import assert from 'node:assert/strict';
import { arrivalPose, ARRIVAL_SECONDS, departureWindow, departurePose, transitLabel, drawWarp } from '../src/graphics/transit.js?v=9.5.9';
import { position } from '../src/graphics/movement.js?v=9.5.9';
import { STEP, VICTORY_MS } from '../src/config.js?v=9.5.9';
const shipUnit={id:'A0',type:'flagship',hp:10,x:100,y:100,k:1,d:1,angle:.3};
test('arrival fades in and joins the original combat path continuously before the first automatic shot',()=>{
    assert.ok(ARRIVAL_SECONDS<2*STEP/1000);
    for(const side of ['A','E']) for(const type of ['fighter','flagship','frigate','dread']) {
        const u={id:side+'0',type,hp:10};const m={start:1000,allies:side==='A'?[u]:[],enemies:side==='E'?[u]:[]};
        const a=position(u,m,0,'high'),b=position(u,m,ARRIVAL_SECONDS-1e-6,'high'),c=position(u,m,ARRIVAL_SECONDS,'high');
        assert.equal(a.transit.alpha,0); assert.equal(b.transit.alpha,1);assert.equal(c.transit,undefined);
        assert.ok(Math.hypot(b.x-c.x,b.y-c.y)<.001,type);
        assert.ok(Math.abs(b.angle-c.angle)<.001 || Math.abs(Math.abs(b.angle-c.angle)-Math.PI*2)<.001,type);
    }
});
test('both factions deploy with staggered arrivals',()=>{
    const f={x:100,y:100};const a=arrivalPose(shipUnit,shipUnit,f,.12,'high');
    const later=arrivalPose({...shipUnit,id:'A4',type:'fighter'},shipUnit,f,.12,'high');
    assert.ok(a.transit.alpha>later.transit.alpha);
    const e={...shipUnit,id:'E0',x:380,d:-1,angle:Math.PI};
    assert.ok(arrivalPose(e,e,{x:380,y:100},.1,'high').x>380); assert.ok(a.x<100);
});
test('departure stays within existing settlement window and fades surviving hulls without mutating them',()=>{
    for(const result of ['win','loss']) {
        const m={result,end:10000}; const w=departureWindow(m,10000);
        assert.ok(w.duration <= (result==='win'?VICTORY_MS:1000));
        assert.equal(departureWindow(m,w.start-1),null);
        const start=departurePose(shipUnit,departureWindow(m,w.start),'high');
        const mid=departurePose(shipUnit,departureWindow(m,w.start+w.duration*.7),'high');
        const end=departurePose(shipUnit,w,'high');
        assert.equal(start.x,shipUnit.x);assert.equal(start.transit.alpha,1);
        assert.ok(mid.x>start.x && end.x>mid.x);assert.equal(end.transit.alpha,0);
        assert.equal(end.angle,shipUnit.angle);assert.equal(shipUnit.transit,undefined);
        const dead={...shipUnit,hp:0};assert.equal(departurePose(dead,w,'high'),dead);
    }
    assert.equal(departureWindow({result:null,end:10000},9999),null);
});
test('phase labels reflect battle clock including emergency withdrawal',()=>{
    const m={start:1000,end:9000,result:null};
    assert.equal(transitLabel(m,1100),'WARP ARRIVAL');assert.equal(transitLabel(m,1600),'FORMATION DEPLOYMENT');
    assert.equal(transitLabel(m,2000),'LIVE COMBAT');
    m.result='win';assert.equal(transitLabel(m,8100),'FLEET WARP-OUT');
    m.result='loss';assert.equal(transitLabel(m,8500),'EMERGENCY WARP');
});
test('warp draw work is bounded, balanced and reduced by graphics quality',()=>{
    const u=arrivalPose(shipUnit,shipUnit,{x:100,y:100},.3,'high');
    function calls(quality){const record=[];const ctx=new Proxy({}, {get(_,n){return (...args)=>{record.push(n);if(n.includes('Gradient'))return {addColorStop(){}};};},set(){return true;}});drawWarp(ctx,u,quality,0);assert.equal(record.filter(n=>n==='save').length,record.filter(n=>n==='restore').length);return record.length;}
    assert.ok(calls('high')>calls('low'));assert.equal(calls('calm'),0);
});
