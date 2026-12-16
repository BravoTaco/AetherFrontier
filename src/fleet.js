import { moduleBuffs, moduleStats } from './progression.js';
// Fleet power, individual ship stats, squadron grouping and fleet construction.
import { s } from './state.js?v=9.6.1';
import { shipBuffs, techRank, researchCatalog } from './research.js?v=9.6.1';
import { classes, foe, enemyPlan } from './config.js?v=9.6.1';
export const basePower = (roster = s) => 10 + roster.fighter * 12 + roster.frigate * 45 + roster.dread * 180;
// Legacy research defines the unmodified fleet budget; new bonuses are
// applied after normalization, so the normalization cannot cancel them.
export const engineeringScale = rank => 1.12 ** Math.min(rank,12) * 1.09 ** Math.max(0,rank-12);
export const mastery = roster => Math.min(10,Math.floor(roster.fighter/10))*2 + Math.min(10,Math.floor(roster.frigate/5))*2;
export const legacyPower = (rank = s.research, roster = s) => Math.floor(basePower(roster) * engineeringScale(rank) * (1+mastery(roster)/100));
export function powerAt(rank = s.research, ranks = s.tech, roster = s) {
    const stats = moduleStats();
    let hp = 0, buffedHp = 0, dps = 0, buffedDps = 0;
    for (const [type, count] of [['flagship', 1], ['fighter', roster.fighter], ['frigate', roster.frigate], ['dread', roster.dread]]) {
        const k = classes[type], p = k.p * count, b = moduleBuffs(shipBuffs(type, ranks),type,stats);
        hp += p * (k.h + k.sh);
        buffedHp += p * (k.h * b.hull + k.sh * b.shield);
        dps += p * k.damage;
        buffedDps += p * k.damage * b.damage;
    }
    // Equivalent power balances offensive and defensive capacity; abilities are tactical, not rating bonuses.
    return Math.floor(legacyPower(rank, roster) * Math.sqrt(buffedHp / hp * buffedDps / dps) + 1e-9);
}
export const power = () => powerAt();
// Use the actual rating calculation with a hypothetical rank map. Never mutate the save.
export function researchPowerPreview(key, quantity = 1) {
    const before = power();
    const def = Object.hasOwn(researchCatalog, key) ? researchCatalog[key] : null;
    const rank = techRank(key);
    const after = !def || !quantity || rank >= def.max ? before : powerAt(s.research, { ...s.tech, [key]: Math.min(def.max, rank + quantity) });
    return { before, after, gain: after - before };
}
export function applyShipResearch(units, stats = moduleStats()) {
    for (const u of units) {
        const b = moduleBuffs(shipBuffs(u.type),u.type,stats);
        u.hp = u.maxHp *= b.hull;
        u.shield = u.maxShield *= b.shield;
        u.damage *= b.damage;
        u.p *= Math.sqrt(b.damage * (classes[u.type].h * b.hull + classes[u.type].sh * b.shield) / (classes[u.type].h + classes[u.type].sh));
    }
}
export const recommended = () => {
    let i = s.highest + 1;
    const fleetPower = power();
    while ((i + 1) % 5 !== 0 && foe(i + 1).power <= fleetPower)
        i++;
    return i;
};
export const level = () => 1 + Math.floor(Math.sqrt(s.xp / 30));
export function unit(type, weight, index, enemy, mult = 1) {
    let k = classes[type];
    let p = k.p * weight * mult;
    return { id: (enemy ? 'E' : 'A') + index, type, weight, p, maxHp: p * k.h / 10, hp: p * k.h / 10, maxShield: p * k.sh / 10, shield: p * k.sh / 10, damage: p * k.damage / 10 * k.cd, cd: k.cd * 1000, next: 0, hit: 0, dead: 0, crit: false };
}
export function group(count, limit) {
    let n = Math.min(count, limit);
    return Array.from({ length: n }, (_, i) => Math.floor(count / n) + (i < count % n ? 1 : 0));
}
export function normalizeFleet(units, p) {
    let hp = units.reduce((n, u) => n + u.maxHp + u.maxShield, 0);
    let dps = units.reduce((n, u) => n + u.damage / (u.cd / 1000), 0);
    for (let u of units) {
        let h = p * 1.2 / hp;
        u.maxHp *= h;
        u.hp = u.maxHp;
        u.maxShield *= h;
        u.shield = u.maxShield;
        u.damage *= p * .10 / dps;
    }
}
export function hostileFleet(i, ep) {
    let enemies = [];
    for (let [type, count, share] of enemyPlan(i).rows)
        for (let j = 0; j < count; j++)
            enemies.push(unit(type, 1, enemies.length, true, ep * share / count / classes[type].p));
    return enemies;
}
export const alive = arr => arr.filter(u => u.hp > 1e-8);
export const total = (arr, key) => arr.reduce((n, u) => n + u[key], 0);
export const health = arr => (total(arr, 'hp') + total(arr, 'shield')) / Math.max(.001, total(arr, 'maxHp') + total(arr, 'maxShield'));
