import test from 'node:test';
import assert from 'node:assert/strict';
import { resetState, s } from '../src/state.js?v=9.6.1';
import { rates, purchaseQuote } from '../src/economy.js';
import { stepBossMove, bossShotMultiplier } from '../src/boss.js';
import { startBattle } from '../src/combat.js';
import { expeditionAt, settleExpedition } from '../src/exploration.js';
import { craftPrice, modifyModule, moduleStats, workshop } from '../src/progression.js';

test('ship unlocks apply to Max and preserve legacy purchases',()=>{
    resetState();
    Object.assign(s,{ore:5000,aether:5000,credits:5000});
    for (const [key,level] of [['frigate',5],['dread',12]]) {
        s.highest=level-2;
        assert.equal(purchaseQuote(key,'max').affordable,false);
        assert.equal(purchaseQuote(key,5).unlock,level);
        s[key]=1;
        assert.ok(purchaseQuote(key).affordable);
        s[key]=0;
        s.highest++;
        assert.ok(purchaseQuote(key,'max').affordable);
    }
});
test('five-unit milestones improve conversion without increasing input',()=>{
    resetState();
    Object.assign(s,{ore:100,aether:100,drone:5,refinery:5,trade:5});
    const r=rates();
    assert.deepEqual([r.oreIn,r.oreOut,r.aeIn,r.aeOut,r.crIn],[12.5,15,6.25,3.75,28.125]);
});
test('unfused copies cannot bypass the alloy curve',()=>{
    resetState();
    workshop().alloy=310;
    for (const amount of [10,20,40,80,160]) {
        assert.equal(craftPrice('relay'),amount);
        assert.ok(modifyModule('relay','craft'));
    }
    assert.equal(workshop().alloy,0);
    for (let i=0;i<4;i++)assert.ok(modifyModule('relay','fuse'));
    assert.equal(workshop().ranks.relay,5);
});
test('shield pulse blocks siphon and the wave arrives only once',()=>{
    resetState();
    for(const i of [4,9]){
        startBattle(10000,true,i);
        const m=s.mission, count=m.enemies.length;
        m.braceUntil=15000;
        for(const u of m.enemies){u.hp*=.35;u.shield=0;}
        stepBossMove(m,11000);
        assert.equal(m.bossMove.readyAt,13000);
        stepBossMove(m,13000);
        stepBossMove(m,13500);
        if(i===4)assert.equal(m.bossMove.disrupted,true);
        else assert.equal(m.enemies.length,count+2);
    }
});
test('ambush and decoys respond to different counters',()=>{
    resetState();
    startBattle(10000,true,14);
    const m=s.mission,a=m.allies[0],b=m.enemies[0];
    b.shield=0;
    m.bossMove={resolved:true,endsAt:16000};
    assert.equal(bossShotMultiplier(m,b,a,14000,'balanced'),1.4);
    m.boostUntil=15000;
    assert.equal(bossShotMultiplier(m,b,a,14000,'balanced'),1);
    assert.equal(bossShotMultiplier(m,a,b,14000,'balanced'),1);
    m.i=19;
    assert.equal(bossShotMultiplier(m,a,b,14000,'balanced'),.45);
    assert.equal(bossShotMultiplier(m,a,b,14000,'heavy'),1);
});
test('elite gear requires a route victory before crafting and deploys with the fleet',()=>{
    resetState();
    workshop().alloy=50;
    for (const [i,id] of [[2,'burst'],[12,'ward']]){
        assert.equal(modifyModule(id,'craft'),false);
        const expedition=expeditionAt(i,true);
        assert.ok(expedition.power>expeditionAt(i).power);
        settleExpedition({result:'loss',expedition});
        assert.equal(workshop().ranks[id],undefined);
        settleExpedition({result:'win',expedition});
        assert.ok(modifyModule(id,'equip'));
        assert.equal(moduleStats()[id],true);
        assert.equal(craftPrice(id),20);
    }
});
