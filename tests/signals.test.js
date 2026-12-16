import test from 'node:test';
import assert from 'node:assert/strict';
import { s, resetState } from '../src/state.js?v=9.6.1';
import { chooseSignal, resolveSignal, signals } from '../src/signals.js';
import { startBattle } from '../src/combat.js?v=9.6.1-signals';
import { stepBossMove, stepRegionalTrait, bossShotMultiplier } from '../src/boss.js?v=9.6.1-signals';

test('pending signal survives farming and cashes out once', () => {
    resetState();
    const m = {i:0,result:'win'};
    resolveSignal(m,10000);
    assert.ok(!s.signal);
    resolveSignal(m,20000);
    const offer = s.signal;
    resolveSignal(m,30000);
    assert.equal(s.signal, offer);
    chooseSignal(false);
    chooseSignal(false);
    assert.equal(s[signals[offer.id].resource],offer.amount);
});

test('contracts attach only to the next challenge and use combat completion time', () => {
    for (let id=0;id<4;id++) {
        for (const pass of [false,true]) {
            resetState();
            s.signal = {id,amount:50};
            chooseSignal(true);
            startBattle(1000);
            assert.equal(s.mission.contract,null);
            startBattle(2000,true);
            const m = s.mission;
            assert.equal(s.signal,null);
            m.result = 'win';
            m.resolvedAt = pass ? 11000 : 11500;
            if (!pass) Object.assign(m.allies[0],{hp:0,shield:0});
            m.commandUsed = !pass;
            resolveSignal(m,13000);
            resolveSignal(m,13000);
            assert.equal(s[signals[id].resource],pass ? 200 : 0);
        }
    }
});

test('regional attacks drain, repair, punish wrecks and hit exposed hulls', () => {
    const ally = {hp:100,maxHp:100,shield:100};
    const host = {hp:50,maxHp:100};
    const m = {boss:true,i:4,start:0,allies:[ally],enemies:[host]};
    m.bossMove={readyAt:5000,endsAt:5000};
    m.braceUntil=0;
    stepBossMove(m,5000);
    assert.ok(Math.abs(ally.shield-55)<1e-8);
    assert.equal(host.hp,75);
    m.i=24;
    stepRegionalTrait(m,5000);
    assert.equal(host.hp,87);
    m.i=34;
    m.enemies.push({hp:0,dead:6000});
    stepRegionalTrait(m,6000);
    assert.ok(Math.abs(ally.shield-55*.96)<1e-8);
    m.i=44;
    stepRegionalTrait(m,8000);
    assert.equal(ally.hp,100);
    ally.shield=0;
    stepRegionalTrait(m,12000);
    assert.equal(ally.hp,93);
});

test('Prism and Siege counter different boss defenses', () => {
    const m = {boss:true,i:14,build:{}};
    const multiplier = shield => bossShotMultiplier(m,{id:'A0'},{shield},500,'balanced');
    assert.equal(multiplier(1),.8);
    m.build.core='prism';
    assert.equal(multiplier(1),1);
    m.i=54;
    assert.equal(multiplier(0),.8);
    m.build.doctrine='siege';
    assert.equal(multiplier(0),1);
});
