import test from 'node:test';
import assert from 'node:assert/strict';
import { s,resetState } from '../src/state.js?v=9.6.1';
import { foe } from '../src/config.js?v=9.6.1';
import { startBattle,finish,launch } from '../src/combat.js?v=9.6.1-galaxy';
import { queueExpedition,expeditionAt,stepExpedition,battleSpoils } from '../src/exploration.js';

globalThis.document={getElementById:()=>({})};
function setupRoute() {
    resetState();
    s.highest=59;
    s.sector=1;
    startBattle(10000);
}
function complete(result='win') {
    s.mission.result=result;
    finish(s.mission,s.mission.start+12000);
}
test('routes require unlocked signals and respect queued commands',()=>{
    setupRoute();
    for(const i of [-3,1,4,5,62,2.1,NaN]) assert.equal(queueExpedition(i),false);
    s.queued=true;
    assert.equal(queueExpedition(2),false);
    s.queued=false;
    s.farmTarget=0;
    assert.equal(queueExpedition(2),false);
    s.farmTarget=null;
    assert.ok(queueExpedition(2));
    assert.equal(queueExpedition(7),false);
    complete();
    assert.equal(s.mission.expedition.i,2);
    assert.equal(queueExpedition(7),false);
});
test('expedition defeats preserve current farm, accepted contract and campaign progress',()=>{
    setupRoute();
    s.signal={id:1,amount:25,accepted:true};
    queueExpedition(17);
    complete();
    complete('loss');
    assert.equal(s.mission.i,1);
    assert.equal(s.highest,59);
    assert.equal(s.farmResults[17],undefined);
    assert.ok(s.signal.accepted);
    assert.match(s.expeditionReport,/Retreat/);
});
test('first clear pays extra alloy once, deep routes multiply base loot and skip farm history',()=>{
    setupRoute();
    for(let n=0;n<2;n++){
        queueExpedition(7);
        complete();
        const {ore,workshop:{alloy}}=s;
        complete();
        assert.equal(s.ore-ore,foe(7).ore*5);
        assert.equal(s.workshop.alloy-alloy,n?1:13);
        assert.equal(s.explored[7],n+1);
        assert.equal(s.farmResults[7],undefined);
    }
    assert.equal(battleSpoils(2,null,expeditionAt(2)).ore,foe(2).ore*3);
});
test('debris, ion pulses, archives and blight apply on schedule',()=>{
    setupRoute();
    for(const i of [2,12,22,32]){
        startBattle(10000,false,null,expeditionAt(i));
        const m=s.mission;
        const u=m.enemies[0];
        u.hp=u.maxHp*.5;
        u.shield=u.maxShield*.5;
        stepExpedition(m,10500);
        assert.equal(u.hp,u.maxHp*.5);
        stepExpedition(m,i===22?14000:13000);
        if(i===2)assert.equal(u.hp,u.maxHp*.5*.92);
        if(i===12){
            assert.equal(u.shield,u.maxShield*.25);
            stepExpedition(m,16000);
            assert.equal(u.shield,u.maxShield*.5);
        }
        if(i===22){
            assert.ok(u.shield>u.maxShield*.5);
            complete();
            assert.ok(s.workshop.ranks.rail);
        }
        if(i===32)assert.ok(u.hp>u.maxHp*.5);
    }
});
test('gravity delays shots and the core boosts hostile fire and pays capped reactor overflow',()=>{
    setupRoute();
    for(const i of [42,52]){
        startBattle(10000,false,null,expeditionAt(i));
        const m=s.mission;
        launch(m,m.enemies[0],m.allies[0],100,10000,'fighter');
        assert.equal(m.pending[0].due,i===42?11000:10500);
        assert.equal(m.pending[0].amount,i===52?120:100);
    }
    complete();
    assert.equal(s.cores.arc,1);
    s.cores.arc=3;
    startBattle(30000,false,null,expeditionAt(52));
    const before=s.workshop.alloy;
    complete();
    assert.equal(s.workshop.alloy-before,11);
});
