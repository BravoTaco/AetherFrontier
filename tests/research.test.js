import test from 'node:test';
import assert from 'node:assert/strict';
import { s, resetState, loadGame, persistGame } from '../src/state.js?v=9.6.1';
import { buyTech, techRank, techCost, techQuote, researchCatalog, commandBuffs } from '../src/research.js?v=9.6.1';
import { power, legacyPower, researchPowerPreview } from '../src/fleet.js?v=9.6.1';
import { startBattle, stepBattle } from '../src/combat.js?v=9.6.1';
import { ability } from '../src/abilities.js?v=9.6.1';
import { STEP } from '../src/config.js?v=9.6.1';
const t = 100000;
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-7, `${a} != ${b}`);
globalThis.document = { getElementById: () => ({textContent:''}) };
test('research costs only credits, scales, and rejects unaffordable or invalid purchases', () => {
    resetState(); Object.assign(s,{credits:400,ore:42,aether:17});
    assert.equal(techCost('weapons'),125); assert.ok(buyTech('weapons'));
    assert.equal(s.credits,275); assert.equal(s.ore,42); assert.equal(s.aether,17);
    assert.equal(techRank('weapons'),1); assert.equal(techCost('weapons'),207);
    assert.ok(buyTech('weapons')); assert.equal(s.credits,68);
    assert.ok(!buyTech('weapons')); assert.ok(!buyTech('invalid')); assert.equal(techRank('weapons'),2);
});
test('research buffs apply after normalization to allies only on the next battle', () => {
    resetState(); Object.assign(s,{fighter:3,frigate:2,dread:1,research:3,credits:10000});
    startBattle(t); const original = structuredClone(s.mission);
    assert.equal(power(),legacyPower());
    for(const k of ['weapons','armor','shields','flagship','fighter','frigate','dread']) assert.ok(buyTech(k));
    assert.deepEqual(s.mission,original); assert.ok(power()>legacyPower());
    startBattle(t); const m = s.mission;
    for(let i=0;i<m.allies.length;i++) {
        const u=m.allies[i], prev=original.allies[i], spec=1+researchCatalog[u.type].step;
        near(u.damage/prev.damage,1.05*spec); near(u.maxHp/prev.maxHp,1.05*spec); near(u.maxShield/prev.maxShield,1.05*spec);
        assert.equal(u.hp,u.maxHp); assert.equal(u.shield,u.maxShield);
    }
    assert.deepEqual(m.enemies,original.enemies);
});
test('class-specific research leaves other ship stats unchanged', () => {
    resetState(); Object.assign(s,{fighter:1,frigate:1,dread:1,credits:500});
    startBattle(t); const before = structuredClone(s.mission.allies);
    assert.ok(buyTech('flagship')); startBattle(t);
    near(s.mission.allies[0].damage/before[0].damage,1.12);
    assert.deepEqual(s.mission.allies.slice(1),before.slice(1));
});
test('commander research affects overcharge damage, shield restoration, barrage and new cooldowns', () => {
    resetState(); Object.assign(s,{credits:10000});
    buyTech('cooldown'); buyTech('potency'); startBattle(t);
    const m = s.mission, a = m.allies[0], b = commandBuffs();
    a.shield=0; ability('brace',t); near(a.shield,a.maxShield*.57); assert.equal(s.cooldowns.brace,t+19500);
    ability('boost',t); near(m.overchargeMultiplier,1.6825); assert.equal(s.cooldowns.boost,t+21450);
    ability('barrage',t); near(m.pending.reduce((n,e)=>n+e.amount,0),power()*.1365);
    assert.equal(s.cooldowns.barrage,t+27300);
    const oldCd=s.cooldowns.boost; buyTech('cooldown'); assert.equal(s.cooldowns.boost,oldCd);
    // Actual weapon launch consumes the upgraded overcharge multiplier.
    m.next=t+1000; stepBattle(m,t+1000);
    const shot=m.pending.find(e=>e.a==='A0' && e.kind!=='barrage');
    near(shot.amount,a.damage*b.overcharge);
});
test('skill caps are enforced and old saves receive zero ranks; new ranks survive save and reset', () => {
    let raw=JSON.stringify({version:7,credits:2000,research:4});
    globalThis.localStorage={getItem:()=>raw,setItem:(_,v)=>{raw=v}};
    resetState(); loadGame(); assert.equal(techRank('weapons'),0); assert.equal(s.research,4);
    assert.ok(buyTech('weapons')); persistGame(t); resetState(); loadGame();
    assert.equal(techRank('weapons'),1); assert.equal(s.credits,1875);
    s.tech.cooldown=researchCatalog.cooldown.max; s.credits=1e20;
    assert.equal(techCost('cooldown'),Infinity); assert.ok(!buyTech('cooldown'));
    near(commandBuffs().cooldown,.5); resetState(); assert.equal(techRank('weapons'),0);
});

test('all next-rank power previews match actual purchases without mutating game state', () => {
    resetState(); Object.assign(s,{fighter:10,frigate:5,dread:2,research:3,credits:1e9});
    for (const key of Object.keys(researchCatalog)) {
        const before = structuredClone(s);
        const preview = researchPowerPreview(key);
        assert.deepEqual(s,before);
        assert.equal(preview.before,power());
        assert.ok(buyTech(key));
        assert.equal(preview.after,power());
        assert.equal(preview.gain,preview.after-preview.before);
        if (key==='cooldown'||key==='potency') assert.equal(preview.gain,0);
        else assert.ok(preview.gain>0);
    }
});
test('power previews account for unowned classes, rounding, max ranks and invalid keys', () => {
    resetState();
    assert.deepEqual(researchPowerPreview('fighter'),{before:10,after:10,gain:0});
    assert.deepEqual(researchPowerPreview('shields'),{before:10,after:10,gain:0});
    s.tech.flagship=researchCatalog.flagship.max;
    assert.equal(researchPowerPreview('flagship').gain,0);
    assert.equal(researchPowerPreview('unknown').gain,0);
});
test('research batches charge each rank and preview the exact resulting fleet power', () => {
    resetState();
    Object.assign(s, { frigate: 4, credits: 700 });
    const quote = techQuote('frigate', 'max');
    assert.equal(quote.quantity, 3);
    assert.equal(quote.cost[2], 538);
    const preview = researchPowerPreview('frigate', quote.quantity);
    assert.ok(buyTech('frigate', 'max'));
    assert.equal(s.credits, 162);
    assert.equal(techRank('frigate'), 3);
    assert.equal(power(), preview.after);
});
