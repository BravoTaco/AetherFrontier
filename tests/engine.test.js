import test from 'node:test';
import assert from 'node:assert/strict';
import { s, resetState } from '../src/state.js?v=9.5.0';
import { produce, rates } from '../src/economy.js?v=9.5.0';
import { startBattle, stepBattle, launch, resolveShots } from '../src/combat.js?v=9.5.0';
import { power, health } from '../src/fleet.js?v=9.5.0';
import { foe, STEP } from '../src/config.js?v=9.5.0';
import { advance } from '../src/simulation.js?v=9.5.0';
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
