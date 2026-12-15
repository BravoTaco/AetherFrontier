import test from 'node:test';
import assert from 'node:assert/strict';
import { damage, startBattle } from '../src/combat.js?v=9.5.5';
import { s, resetState } from '../src/state.js?v=9.5.5';
import { ability } from '../src/abilities.js?v=9.5.5';
import { shieldAngle, shieldRadii, shieldVisualState, shieldImpact, shieldField, shieldRecharge, SHIELD_BREAK_MS, SHIELD_HIT_MS, SHIELD_RESTORE_MS } from '../src/graphics/shields.js?v=9.5.5';
globalThis.document={getElementById:()=>({textContent:''})};
const source={id:'E1',x:300,y:100,weight:1};
const ship={id:'A1',type:'frigate',x:100,y:100,k:1,angle:0,hp:100,maxHp:100,shield:50,maxShield:50,weight:1};
function record(draw){
    const calls=[];
    const ctx=new Proxy({globalAlpha:1},{get(o,k){if(k in o)return o[k];return (...args)=>{calls.push([k,...args]);if(k==='createRadialGradient')return {addColorStop(...a){calls.push(['stop',...a]);}};};},set(o,k,v){o[k]=v;calls.push([k,v]);return true;}});
    draw(ctx);
    assert.equal(calls.filter(c=>c[0]==='save').length,calls.filter(c=>c[0]==='restore').length);
    for(const c of calls) for(const n of c.slice(1)) if(typeof n==='number') assert.ok(Number.isFinite(n));
    return calls;
}
test('shield impact metadata records real absorption and a single zero crossing, without changing damage',()=>{
    const m={events:[]},a={...source},b={...ship};
    damage(m,a,b,15,1000,'fighter');
    assert.equal(b.shield,35);assert.equal(b.hp,100);
    assert.equal(m.events[0].shieldDamage,15);assert.equal(m.events[0].shieldBroken,false);
    damage(m,a,b,40,1500,'fighter');
    assert.equal(b.shield,0);assert.equal(b.hp,95);
    assert.equal(m.events[1].shieldBroken,true);assert.equal(m.events[1].shieldBefore,35);assert.equal(m.events[1].shieldAfter,0);assert.equal(m.events[1].hullDamage,5);
    damage(m,a,b,10,2000,'fighter');assert.equal(m.events[2].shieldBroken,false);assert.equal(m.events[2].shield,false);assert.equal(b.hp,85);assert.equal(a.dealt,65);
});
test('simultaneous impacts aggregate shield loss, prefer direct incidence, retain the breaking attacker',()=>{
    const m={events:[]},b={...ship},a={...source},c={...source,id:'E2'},d={...source,id:'E3'};
    damage(m,a,b,5,1000,'fighter',true);damage(m,c,b,20,1000,'fighter');damage(m,d,b,30,1000,'crit',true);
    assert.equal(m.events.length,1);const e=m.events[0];
    assert.equal(e.shieldSource,'E2');assert.equal(e.shieldSplash,false);assert.equal(e.breakSource,'E3');assert.equal(e.shieldDamage,50);assert.equal(e.hullDamage,5);assert.equal(e.amount,55);assert.equal(e.shieldBroken,true);
    damage(m,c,b,1,1000,'fighter');assert.equal(e.breakSource,'E3');assert.equal(e.shieldBroken,true);assert.equal(e.hullDamage,6);
});
test('shield pulse records actual recharge and recharged shields can break again',()=>{
    resetState();startBattle(1000);const m=s.mission,b=m.allies[0],a=m.enemies[0];
    damage(m,a,b,b.shield,1100,'fighter');assert.equal(b.shield,0);
    ability('brace',1200);const e=m.events.find(e=>e.kind==='shieldRestore');assert.ok(e);assert.equal(e.shieldBefore,0);assert.equal(e.shieldAfter,b.shield);assert.ok(b.shield>0);
    damage(m,a,b,b.shield,1500,'fighter');assert.equal(m.events.filter(e=>e.shieldBroken).length,2);
});
test('shield bar eases between actual values and never alters underlying shield stats',()=>{
    const b={...ship,shield:10},e={kind:'impact',b:b.id,at:1000,shieldBefore:50,shieldAfter:10,shieldDamage:40};
    assert.equal(shieldVisualState(b,[e],1000),1);assert.ok(shieldVisualState(b,[e],1100)>.2);assert.equal(shieldVisualState(b,[e],1240),.2);assert.equal(b.shield,10);
    const restore={kind:'shieldRestore',b:b.id,at:1100,shieldBefore:10,shieldAfter:35};b.shield=35;
    assert.equal(shieldVisualState(b,[e,restore],1100),.2);assert.equal(shieldVisualState(b,[e,restore],1340),.7);assert.equal(shieldVisualState(b,[e],1110),.7);
});
test('ellipse impact follows incident ray and rotated ship orientation',()=>{
    assert.equal(shieldAngle(ship,source),0);
    const rotated={...ship,angle:Math.PI/2};assert.ok(Math.abs(shieldAngle(rotated,source)+Math.PI/2)<1e-8);
    const [rx,ry]=shieldRadii(ship),an=shieldAngle(ship,{x:200,y:200});assert.ok(Math.abs(rx*Math.cos(an)-ry*Math.sin(an))<1e-8);
});
test('localized ripples, shattering and recharge are time bounded, quality scaled and nonmutating',()=>{
    const e={kind:'impact',at:1000,shield:true,shieldDamage:25,shieldAfter:25,shieldSplash:false};const before=JSON.stringify([ship,e]);
    const hit=q=>record(c=>shieldImpact(c,ship,e,120,q,0,source));
    assert.ok(hit('high').length>hit('low').length);assert.ok(hit('low').length>hit('calm').length);
    assert.deepEqual(record(c=>shieldImpact(c,ship,e,SHIELD_HIT_MS)),[]);assert.deepEqual(record(c=>shieldImpact(c,ship,{...e,shield:false},100)),[]);
    const broken={...e,shieldBroken:true,shieldAfter:0};const b={...ship,shield:0};
    const breakHigh=record(c=>shieldImpact(c,b,broken,350,'high',3,source));const breakCalm=record(c=>shieldImpact(c,b,broken,350,'calm',3,source));assert.ok(breakHigh.length>breakCalm.length);assert.deepEqual(record(c=>shieldImpact(c,b,broken,SHIELD_BREAK_MS)),[]);
    const restore={kind:'shieldRestore'};assert.ok(record(c=>shieldRecharge(c,ship,restore,100)).length);assert.deepEqual(record(c=>shieldRecharge(c,ship,restore,SHIELD_RESTORE_MS)),[]);
    assert.deepEqual(record(c=>shieldField(c,ship,1000,false)),[]);assert.ok(record(c=>shieldField(c,ship,1000,true)).length);assert.deepEqual(record(c=>shieldField(c,b,1000,true)),[]);
    assert.equal(JSON.stringify([ship,e]),before);
});
