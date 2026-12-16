import test from 'node:test';
import assert from 'node:assert/strict';
import { s, resetState } from '../src/state.js?v=9.6.1';
import { awardCore, buildMultiplier } from '../src/loadout.js';
import { startBattle, stepBattle } from '../src/combat.js?v=9.6.1';

test('first win equips, boss guarantees Storm Reactor, copies cap at three', () => {
    resetState();
    awardCore({i:0}, () => 0);
    assert.equal(s.core, 'plasma');
    awardCore({i:0}, () => .9);
    assert.equal(s.cores.plasma, 1);
    awardCore({i:4,boss:true}, () => 0);
    assert.equal(s.cores.arc, 1);
    assert.equal(s.core, 'plasma');
    for (let n=0; n<30; n++) awardCore({i:4,boss:true}, () => .5);
    assert.deepEqual(Object.values(s.cores), Array(6).fill(3));
});

test('opening synergy expires, siege targets exposed hull, armor protects wounded allies', () => {
    const m = {start:0, build:{doctrine:'swarm',core:'plasma',rank:1}};
    const a = {id:'A1', type:'fighter', hp:4, maxHp:10}, b = {id:'E1',shield:2};
    assert.equal(buildMultiplier(m,a,b,1000,false),1.35);
    assert.equal(buildMultiplier(m,a,b,5500,false),1);
    a.type = 'frigate';
    Object.assign(m.build,{doctrine:'siege',core:'prism'});
    assert.equal(buildMultiplier(m,a,b,6000,false),1.16);
    b.shield = 0;
    assert.equal(buildMultiplier(m,a,b,6000,false),1.2);
    m.build.core = 'armor';
    assert.equal(buildMultiplier(m,b,a,6000,false),.92);
    m.build.core = 'nova';
    b.shield = 1;
    assert.equal(buildMultiplier(m,a,b,6000,true),1.32);
});

test('arc hits three formations and loadout changes wait until next deployment', () => {
    resetState();
    Object.assign(s,{sector:19, core:'arc', cores:{arc:1,siphon:1}, doctrine:'fortress'});
    startBattle(10000);
    const m = s.mission;
    s.core = 'siphon';
    stepBattle(m,13000);
    assert.equal(m.events.filter(e=>e.kind==='arc').length,3);
    assert.equal(m.events.filter(e=>e.kind==='impact').length,3);
    m.pending = [];
    m.allies[0].shield = 0;
    stepBattle(m,15000);
    assert.equal(m.allies[0].shield,m.allies[0].maxShield*.25);
    startBattle(20000);
    s.mission.allies[0].shield = 0;
    stepBattle(s.mission,24000);
    assert.equal(s.mission.allies[0].shield,s.mission.allies[0].maxShield*.08);
});
