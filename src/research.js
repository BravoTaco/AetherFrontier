// Permanent, credit-only research. Ranks are additive within each track.
import { s } from './state.js?v=9.6.1';
export const researchCatalog = {
    weapons: { name: 'Aether weapon systems', group: 'Fleet systems', icon: '✦', base: 350, growth: 1.65, max: 100, step: .05, description: 'All allied weapon damage' },
    armor: { name: 'Composite armor', group: 'Fleet systems', icon: '⬡', base: 300, growth: 1.65, max: 100, step: .05, description: 'All allied hull capacity' },
    shields: { name: 'Aether shield matrices', group: 'Fleet systems', icon: '◈', base: 300, growth: 1.65, max: 100, step: .05, description: 'All allied shield capacity' },
    flagship: { name: 'Flagship core', group: 'Ship specializations', icon: '△', base: 250, growth: 1.65, max: 100, step: .12, description: 'Flagship damage, hull and shields' },
    fighter: { name: 'Interceptor systems', group: 'Ship specializations', icon: '➤', base: 400, growth: 1.65, max: 100, step: .08, description: 'Interceptor damage, hull and shields' },
    frigate: { name: 'Frigate systems', group: 'Ship specializations', icon: '➤', base: 650, growth: 1.65, max: 100, step: .08, description: 'Frigate damage, hull and shields' },
    dread: { name: 'Dreadnought systems', group: 'Ship specializations', icon: '➤', base: 1000, growth: 1.65, max: 100, step: .08, description: 'Dreadnought damage, hull and shields' },
    cooldown: { name: 'Command optimization', group: 'Commander skills', icon: '◷', base: 500, growth: 1.65, max: 20, step: .025, description: 'All commander ability cooldowns' },
    potency: { name: 'Aether tactics', group: 'Commander skills', icon: 'ϟ', base: 600, growth: 1.65, max: 20, step: .05, description: 'Overcharge bonus, shield restoration and barrage damage' }
};
export function techRank(key, ranks = s.tech) {
    const def = researchCatalog[key];
    const n = ranks?.[key];
    return def && Number.isFinite(n) ? Math.max(0, Math.min(def.max, Math.floor(n))) : 0;
}
export function techCost(key) {
    const def = Object.hasOwn(researchCatalog, key) ? researchCatalog[key] : null;
    if (!def || techRank(key) >= def.max) return Infinity;
    return Math.ceil(def.base * def.growth ** techRank(key));
}
export function buyTech(key) {
    const cost = techCost(key);
    if (!Number.isFinite(cost) || !Number.isFinite(s.credits) || s.credits < cost) return false;
    const next = techRank(key) + 1;
    if (!s.tech || typeof s.tech !== 'object' || Array.isArray(s.tech)) s.tech = {};
    s.credits -= cost;
    s.tech[key] = next;
    return true;
}
export function shipBuffs(type, ranks = s.tech) {
    const spec = 1 + techRank(type, ranks) * researchCatalog[type].step;
    return {
        damage: spec * (1 + techRank('weapons', ranks) * .05),
        hull: spec * (1 + techRank('armor', ranks) * .05),
        shield: spec * (1 + techRank('shields', ranks) * .05)
    };
}
export function commandBuffs(rank = techRank('potency'), cooldown = techRank('cooldown')) {
    const potency = 1 + rank * .05;
    return { cooldown: 1 - cooldown * .025, overcharge: 1 + .65 * potency,
        restore: Math.min(1, .55 + rank * .02), barrage: .13 * potency };
}
