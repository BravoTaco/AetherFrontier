import test from 'node:test';
import assert from 'node:assert/strict';
import { s, resetState } from '../src/state.js?v=9.6.1';
import { produce, rates, costs, purchaseQuote } from '../src/economy.js?v=9.6.1';
import { startBattle, stepBattle, launch, resolveShots, finish } from '../src/combat.js?v=9.6.1';
import { power, powerAt, health, recommended } from '../src/fleet.js?v=9.6.1';
import { ability } from '../src/abilities.js?v=9.6.1';
import { foe, STEP } from '../src/config.js?v=9.6.1';
import { advance } from '../src/simulation.js?v=9.6.1';
import { stepBossMove, bossMoveStatus } from '../src/boss.js?v=9.6.1';
import { costText } from '../src/economy-ui.js?v=9.6.1';
// The status display is the only DOM dependency in combat settlement.
globalThis.document = { getElementById: () => ({ textContent: '' }) };
const START = 100000;
test('production stops consuming an exhausted stockpile', () => {
    resetState();
    Object.assign(s, { ore: 4, drone: 1, refinery: 2 });
    produce(2);
    assert.equal(s.ore, 0);
    assert.ok(Math.abs(s.aether - 8 / 3) < 1e-8);
    assert.equal(rates().oreOut, 2);
});
test('large fleet keeps its original power and formation cap', () => {
    resetState();
    Object.assign(s, { fighter: 20, frigate: 15, dread: 15, research: 18, sector: 29, highest: 29 });
    startBattle(START);
    assert.equal(s.mission.allies.length, 31);
    assert.equal(s.mission.enemies.length, 28);
    assert.ok(Math.abs(s.mission.allies.reduce((n, u) => n + u.maxHp + u.maxShield, 0) - power() * 1.2) < 1e-7);
    assert.ok(Math.abs(s.mission.enemies.reduce((n, u) => n + u.p, 0) - foe(29).power) < 1e-7);
});
test('projectile damage only occurs at impact', () => {
    resetState(); startBattle(START);
    const m = s.mission, a = m.allies[0], b = m.enemies[0];
    launch(m, a, b, a.damage, START, a.type);
    resolveShots(m, START + STEP - 1);
    assert.equal(health(m.enemies), 1);
    resolveShots(m, START + STEP);
    assert.ok(health(m.enemies) < 1);
    assert.ok(m.events.some(e => e.kind === 'impact' && e.at === START + STEP));
});
test('starter auto combat awards loot and begins another battle', () => {
    resetState(); startBattle(START); advance(START, START + 60000);
    assert.ok(s.kills >= 1); assert.equal(s.ore, s.kills * foe(0).ore);
    assert.ok(s.mission.start > START);
});
test('challenge recommendations can skip sectors up to the next uncleared boss', () => {
    resetState();
    Object.assign(s, { dread: 10, highest: 5 });
    assert.equal(recommended(), 9);
    s.highest = 8;
    assert.equal(recommended(), 9);
    s.highest = 9;
    assert.equal(recommended(), 14);
});
test('ship purchase previews include engineering and class research without changing the roster', () => {
    resetState();
    Object.assign(s, { fighter: 4, frigate: 1, research: 1, tech: { frigate: 3, weapons: 1, armor: 1 } });
    const before = structuredClone(s);
    const projected = powerAt(s.research, s.tech, { ...s, frigate: 2 });
    assert.equal(projected - power(), 71);
    assert.deepEqual(s, before);
    s.frigate++;
    assert.equal(power(), projected);
});
test('an assisted unlock stays flagged until a farming win without abilities', () => {
    resetState();
    startBattle(START, true, 11);
    ability('boost', START);
    s.mission.result = 'win';
    finish(s.mission, START + 10000);
    assert.deepEqual(s.assistedFarms, [11]);
    assert.equal(s.sector, 11);
    ability('brace', START + 10000);
    s.mission.result = 'win';
    finish(s.mission, START + 20000);
    assert.deepEqual(s.assistedFarms, [11]);
    s.mission.result = 'win';
    finish(s.mission, START + 30000);
    assert.deepEqual(s.assistedFarms, []);
});
test('construction batches sum individually rounded costs and max respects all balances', () => {
    resetState();
    Object.assign(s, { ore: 1000, aether: 17, credits: 1000 });
    const two = costs('fighter', 0).map((n, i) => n + costs('fighter', 1)[i]);
    assert.deepEqual(purchaseQuote('fighter', 2), { quantity: 2, cost: two, affordable: false });
    assert.deepEqual(purchaseQuote('fighter', 'max'), { quantity: 1, cost: costs('fighter'), affordable: true });
    assert.equal(s.fighter, 0);
});
test('purchase labels use compact values starting at one thousand', () => {
    const price = [12345, 9876, 2450000];
    assert.equal(costText(price), '12.35K ore · 9.88K ae · 2.45M cr');
    assert.equal(costText([999, 1000, 0]), '999 ore · 1K ae');
    assert.equal(costText([1000000000, 0, 0]), '1B ore');
    assert.equal(costText([0, 0, 1e18]), '1.00e+18 cr');
});
test('a farming switch settles the current fight and records the unaided result first', () => {
    resetState();
    Object.assign(s, { highest: 39, sector: 38, farmTarget: 35 });
    startBattle(START);
    s.mission.result = 'win';
    finish(s.mission, START + 10000);
    assert.equal(s.ore, foe(38).ore);
    assert.equal(s.farmResults[38], 'win');
    assert.equal(s.sector, 35);
    assert.equal(s.mission.i, 35);
    assert.equal(s.farmTarget, null);
});
test('the Corrupted Expanse boss telegraphs its shield surge and Barrage disrupts it', () => {
    resetState();
    startBattle(START, true, 34);
    const m = s.mission;
    for (const enemy of m.enemies) { enemy.hp *= .75; enemy.shield = 0; }
    stepBossMove(m, START);
    assert.match(bossMoveStatus(m, START), /Corruption surge in 2s/);
    ability('barrage', START + 500);
    stepBossMove(m, START + 2000);
    assert.match(bossMoveStatus(m, START + 2000), /disrupted/);
    assert.ok(m.enemies.every(u => u.shield === 0));
    startBattle(START, true, 39);
    for (const enemy of s.mission.enemies) { enemy.hp *= .75; enemy.shield = 0; }
    stepBossMove(s.mission, START);
    stepBossMove(s.mission, START + 2000);
    assert.match(bossMoveStatus(s.mission, START + 2000), /active/);
    assert.ok(s.mission.enemies.every(u => u.shield > 0));
});
