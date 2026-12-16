import test from 'node:test';
import assert from 'node:assert/strict';
import { s, resetState } from '../src/state.js?v=9.6.1';
import { rates, costs } from '../src/economy.js';
import { engineeringScale, mastery, power } from '../src/fleet.js';
import { foe } from '../src/config.js?v=9.6.1';
import { startBattle, finish } from '../src/combat.js';
import { farmPlan, farmLoot, preferredFarm } from '../src/farming.js';
import { workshop, socketModule, moduleStats } from '../src/progression.js';
import { expeditionAt } from '../src/exploration.js';
import { forecastRoute } from '../src/forecast.js';

globalThis.document={getElementById:()=>({})};
test('industrial tiers scale the entire supply chain and do not create free inputs',()=>{
    resetState();
    Object.assign(s,{ore:100,aether:50,drone:9,refinery:5,trade:5});
    for(const [sector,mult] of [[1,1],[10,2],[20,6],[30,24],[40,96]]) {
        s.highest=sector-1;
        const r=rates();
        assert.deepEqual([r.oreIn-r.oreOut,r.aeIn-r.aeOut,r.crIn],[7.5*mult,2.5*mult,28.125*mult]);
    }
    Object.assign(s,{ore:0,aether:0,drone:0});
    assert.equal(rates().crIn,0);
});
test('engineering tapers and mixed fleet mastery feeds into deployment',()=>{
    resetState();
    assert.equal(engineeringScale(12),1.12**12);
    assert.equal(engineeringScale(13),1.12**12*1.09);
    Object.assign(s,{research:16,fighter:10,frigate:5});
    assert.equal(mastery(s),4);
    assert.ok(costs('fighter',40)[0]<35*1.18**40);
    startBattle(10000);
    assert.ok(Math.abs(s.mission.allies.reduce((n,u)=>n+u.hp+u.shield,0)-power()*1.2)<1e-6);
});
test('elite patrol previews match actual payouts including the equipped credit bonus',()=>{
    resetState();
    Object.assign(s,{highest:38,sector:38,elitePatrols:true,farmChain:{i:38,wins:4}});
    Object.assign(workshop(),{slots:[null,null,'relay'],ranks:{relay:5}});
    startBattle(10000);
    const m=s.mission;
    assert.deepEqual(m.patrol,{elite:true,bonus:95});
    const reward=farmLoot(38,m.gear,m.patrol);
    assert.equal(reward.power,Math.ceil(foe(38).power*1.2));
    workshop().slots[2]=null;
    m.result='win';
    finish(m,22000);
    assert.equal(s.credits,reward.credits);
    assert.equal(workshop().fragments,1);
    assert.equal(farmPlan(38).bonus,25);
    assert.equal(farmPlan(37).bonus,0);
});
test('assisted boss returns to proven farm and yield preference compares measured speed',()=>{
    resetState();
    Object.assign(s,{highest:38,sector:38,farmResults:{37:'win',38:'win'},farmTimes:{37:8,38:20}});
    startBattle(10000,true,39);
    const m=s.mission;
    m.commandUsed=true;
    m.result='win';
    assert.equal(preferredFarm(m),38);
    s.farmMode='yield';
    assert.equal(preferredFarm(m),37);
    s.farmMode='newest';
    assert.equal(preferredFarm(m),39);
    s.farmMode='boss';
    finish(m,22000);
    assert.equal(s.highest,39);
    assert.equal(s.mission.i,38);
    assert.equal(workshop().blueprints,1);
});
test('evolution consumes materials once and switching sockets updates bonuses only for equipped modules',()=>{
    resetState();
    const w=workshop();
    Object.assign(w,{alloy:40,blueprints:1,fragments:2,ranks:{lance:5},slots:['lance',null,null]});
    assert.equal(socketModule('lance','damage'),false);
    w.fragments++;
    assert.ok(socketModule('lance','damage'));
    assert.equal(moduleStats().damage,26);
    assert.deepEqual([w.alloy,w.blueprints,w.fragments],[0,0,0]);
    assert.ok(socketModule('lance','loot'));
    assert.equal(moduleStats().loot,20);
    w.slots[0]=null;
    assert.equal(moduleStats().loot,0);
});
test('route forecasts do not touch live battle, resources, cooldowns or contracts',()=>{
    resetState();
    Object.assign(s,{highest:22,sector:21,dread:8,research:7,signal:{accepted:true,id:2,amount:50}});
    startBattle(10000);
    const before=structuredClone(s);
    for(const active of [false,true])assert.ok(forecastRoute(expeditionAt(22),active).label);
    assert.deepEqual(s,before);
});
