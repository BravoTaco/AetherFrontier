import test from 'node:test';
import assert from 'node:assert/strict';
import { weaponStyle, weaponColor, muzzlePoints, weapon, weaponImpact } from '../src/graphics/effects.js?v=9.5.6';
const ship = { id:'A1', type:'fighter', x:100,y:100,k:1,angle:0 };
const target = {id:'E1',x:300,y:130,k:1};
function record(draw) {
    const calls=[];
    const ctx=new Proxy({globalAlpha:1},{get(obj,key){if(key in obj)return obj[key];return (...args)=>{calls.push([key,...args]);if(key==='createRadialGradient'||key==='createLinearGradient')return {addColorStop(...a){calls.push(['stop',...a]);}};};},set(obj,key,val){obj[key]=val;calls.push([key,val]);return true;}});
    draw(ctx);
    assert.equal(calls.filter(c=>c[0]==='save').length,calls.filter(c=>c[0]==='restore').length);
    for(const c of calls)for(const n of c.slice(1))if(typeof n==='number')assert.ok(Number.isFinite(n));
    return calls;
}
test('all classes, shield states and barrage choose their distinct weapon effects',()=>{
    const styles=[['fighter',true,'pulse'],['flagship',false,'railgun'],['frigate',true,'plasma'],['frigate',false,'missile'],['dread',true,'ion'],['dread',false,'reactor']];
    for(const [type,shield,style] of styles)assert.equal(weaponStyle({...ship,type},{shield}),style);
    assert.equal(weaponStyle(ship,{kind:'barrage'}),'barrage');
    assert.equal(weaponColor(ship,'pulse',0),'#64ffed');
    assert.equal(weaponColor({...ship,id:'E1'},'pulse',3),'#d589ff');
});
test('muzzles follow hull heading and scale; travelling bolts retain their launch origin',()=>{
    const a={...ship,k:2,angle:Math.PI/2};
    const [p]=muzzlePoints(a);assert.ok(Math.abs(p.x-111.4)<1e-8);assert.ok(Math.abs(p.y-126)<1e-8);
    const e={at:1000,kind:'fighter'};
    const one=record(c=>weapon(c,ship,target,e,.6,'calm'));
    const two=record(c=>weapon(c,{...ship,x:170,angle:1},target,e,.6,'calm'));
    assert.deepEqual(one,two);
});
test('all weapons render bounded effects in every quality without mutating input or drawing outside flight time',()=>{
    for(const type of ['fighter','flagship','frigate','dread'])for(const shield of [true,false]){
        const a={...ship,type},e={at:1000,kind:type,shield},before=JSON.stringify([a,target,e]);
        const high=record(c=>weapon(c,a,target,e,.55,'high'));
        const low=record(c=>weapon(c,a,target,e,.55,'low'));
        const calm=record(c=>weapon(c,a,target,e,.55,'calm'));
        assert.ok(high.length>low.length&&low.length>=calm.length,type);
        assert.deepEqual(record(c=>weapon(c,a,target,e,-.1)),[]);
        assert.deepEqual(record(c=>weapon(c,a,target,e,1)),[]);
        assert.equal(JSON.stringify([a,target,e]),before);
    }
    assert.ok(record(c=>weapon(c,ship,target,{kind:'barrage',at:1000},.5)).length>0);
});
test('impact flash is time bounded and splash effects are smaller and cheaper',()=>{
    const e={kind:'impact',at:1500,shield:false,splash:false};
    const direct=record(c=>weaponImpact(c,target,e,100,'high',ship));
    const splash=record(c=>weaponImpact(c,target,{...e,splash:true},100,'high',ship));
    assert.ok(direct.length>splash.length);
    assert.deepEqual(record(c=>weaponImpact(c,target,e,420)),[]);
    assert.deepEqual(record(c=>weaponImpact(c,target,e,-1)),[]);
});
