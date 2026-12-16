import test from 'node:test';
import assert from 'node:assert/strict';
import { s } from '../src/state.js?v=9.6.1';
import { purchaseShortfall } from '../src/economy-ui.js';
import { bossCounter } from '../src/boss.js';

test('shortfalls round up, use compact prices and omit covered resources', () => {
    Object.assign(s, { ore: 3.1, aether: 5, credits: 2.99 });
    assert.equal(purchaseShortfall([14003, 5, 3]), '14K ore · 1 cr');
    assert.equal(purchaseShortfall([3, 4, 2]), '');
});

const mission = (i, duration = 0) => ({
    i, boss: true, bossMove: { readyAt: 3000, endsAt: 3000 + duration }
});
test('pulse must be ready before impact and can already cover the hit', () => {
    for (const i of [24, 44]) {
        const m = mission(i);
        assert.equal(bossCounter(m, 1500, { brace: 2500 }).label, 'In time');
        assert.equal(bossCounter(m, 1500, { brace: 3000 }).label, 'Too late');
        m.braceUntil = 4000;
        assert.equal(bossCounter(m, 1500, {}).label, 'Covered');
        assert.equal(bossCounter(m, 3000, {}), null);
    }
});
test('surge switches to the active window and clears on disruption', () => {
    const m = mission(34, 4000);
    assert.equal(bossCounter(m, 2000, { barrage: 4000 }).label, 'After onset');
    assert.deepEqual(bossCounter(m, 5000, {}), {
        key: 'barrage', label: 'Use now', active: true, fraction: .5, seconds: '2.0'
    });
    m.bossMove.disrupted = true;
    assert.equal(bossCounter(m, 5000, {}), null);
    assert.equal(bossCounter(mission(14, 4000), 2000, {}).key, 'boost');
    assert.equal(bossCounter(mission(54, 4000), 2000, {}), null);
});
