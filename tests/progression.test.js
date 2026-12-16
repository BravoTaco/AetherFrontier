import test from 'node:test';
import assert from 'node:assert/strict';
import { resetState, s, loadGame, persistGame } from '../src/state.js?v=9.6.1';
import { startBattle, finish } from '../src/combat.js?v=9.6.1-signals';
import { power } from '../src/fleet.js?v=9.6.1';
import { foe } from '../src/config.js?v=9.6.1';
import { recordBattle, goalStatus, claimGoal, workshop, modifyModule, moduleStats, receiveModule } from '../src/progression.js';
import { resolveSignal } from '../src/signals.js';

globalThis.document = {getElementById:()=>({})};

test('repeatable orders pay banked rounds once and keep partial progress',()=>{
    resetState();
    s.kills=17;
    assert.equal(claimGoal('patrol'),12);
    assert.equal(claimGoal('patrol'),0);
    assert.equal(goalStatus('patrol').current,2);
    s.kills+=3;
    assert.equal(claimGoal('patrol'),4);
    assert.equal(workshop().alloy,16);
    assert.equal(claimGoal('unknown'),0);
});
test('streaks reset on defeat, best survives, medals only pay once',()=>{
    resetState();
    const m={enemies:[{hp:0,weight:10}],allies:[{hp:1}],boss:true,result:'win',i:4,start:2000};
    for(let i=0;i<10;i++)recordBattle(m);
    recordBattle({...m,result:'loss'});
    assert.equal(s.records.streak,0);
    assert.equal(s.records.best,10);
    for(const id of ['streak','first','hunter','silent']) {
        assert.ok(claimGoal(id)>0);
        assert.equal(claimGoal(id),0);
    }
});
test('only successful encounter objectives advance first responder',()=>{
    resetState();
    for(const commandUsed of [false,true,false]) resolveSignal({contract:{id:3,amount:1},allies:[],commandUsed,result:'win',i:0},3000);
    assert.equal(s.contractWins,2);
    assert.equal(claimGoal('aid'),10);
});
test('crafting requires alloy, fusion caps at rank three and recycling preserves installed gear',()=>{
    resetState();
    const w=workshop();
    const run=action=>modifyModule('lance',action);
    assert.equal(run('craft'),false);
    w.alloy=40;
    assert.ok(run('craft') && run('equip'));
    assert.equal(run('fuse'),false);
    assert.equal(run('recycle'),false);
    for(let i=0;i<2;i++)assert.ok(run('craft') && run('fuse'));
    assert.equal(run('craft'),false);
    receiveModule('lance');
    assert.equal(run('fuse'),false);
    assert.ok(run('recycle'));
    assert.equal(w.alloy,14);
    assert.equal(w.slots[0],'lance');
    assert.equal(w.ranks.lance,3);
    assert.equal(w.spares.lance,0);
});
test('equipment changes update power preview immediately and deploy on next battle',()=>{
    resetState();
    s.fighter=10;
    startBattle(1000);
    const before=power(), shot=s.mission.allies[0].damage;
    for(const key of ['lance','plates','relay']){
        receiveModule(key); modifyModule(key,'equip');
    }
    assert.equal(moduleStats().set,'Vanguard');
    assert.equal(moduleStats().damage,12);
    assert.ok(power()>before);
    assert.equal(s.mission.allies[0].damage,shot);
    s.mission.result='win';
    finish(s.mission,9000);
    assert.equal(s.credits,foe(0).credits);
    assert.ok(Math.abs(s.mission.allies[0].damage/shot-1.12)<1e-8);
    modifyModule('relay','equip');
    assert.equal(moduleStats().set,undefined);
    s.mission.result='win';
    finish(s.mission,17000);
    assert.equal(s.credits,2*foe(0).credits+Math.ceil(.15*foe(0).credits));
});
test('existing version 7 saves keep cores and in-flight combat through migration',()=>{
    resetState();
    startBattle(1000);
    delete s.mission.gear;
    let raw=JSON.stringify({...s,cores:{arc:2},core:'arc',highest:29,kills:7});
    globalThis.localStorage={getItem:()=>raw,setItem:(_,value)=>{raw=value;}};
    resetState();loadGame();
    assert.equal(workshop().alloy,0);
    assert.equal(claimGoal('frontier'),30);
    assert.equal(claimGoal('patrol'),4);
    s.mission.result='win';finish(s.mission,9000);
    persistGame(9000);resetState();loadGame();
    assert.equal(s.core,'arc');
    assert.ok(s.cores.arc>=2);
    assert.equal(s.workshop.alloy,35);
    assert.equal(claimGoal('frontier'),0);
});
