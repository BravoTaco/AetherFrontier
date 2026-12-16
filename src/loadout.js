import { s } from './state.js?v=9.6.1';

export const doctrines = {
    swarm: ['Swarm', 'Fighters deal 25% more damage for the first 5s.'],
    fortress: ['Fortress', 'At 5s, surviving formations recover 25% of their shields.'],
    siege: ['Siege', 'Frigates and dreadnoughts deal 20% more damage to targets without shields.']
};

// Weight controls discovery frequency. Each copy improves the same core.
export const cores = {
    plasma: ['Plasma Coil', 'Common', 35, n => '+' + n + '% damage for the first 5s'],
    armor: ['Titan Plating', 'Common', 35, n => 'Take ' + n + '% less damage below half hull'],
    prism: ['Prism Array', 'Rare', 18, n => '+' + n * 2 + '% damage against shields'],
    siphon: ['Flux Siphon', 'Rare', 12, n => 'Recover ' + n + '% shields every 4s'],
    nova: ['Nova Lens', 'Epic', 5, n => '+' + n * 4 + '% critical damage'],
    arc: ['Storm Reactor', 'Legendary', 1, n => 'Every 3s, arc through 3 foes for ' + n * 2 + '% of fleet DPS each']
};
export const coreStrength = rank => 6 + rank * 2;

// Seed each battle independently so saved fights replay identically offline.
function lootRoll(seed) {
    return () => {
        let t = seed = (seed + 0x6D2B79F5) | 0;
        t = Math.imul(t ^ t >>> 15, t | 1);
        t ^= t + Math.imul(t ^ t >>> 7, t | 61);
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

export function awardCore(battle, random = lootRoll(battle.start ^ battle.i)) {
    const ranks = s.cores;
    if (battle.expedition?.region === 5) {
        if (ranks.arc >= 3) { battle.overflowCore = true; return; }
        ranks.arc = (ranks.arc || 0) + 1;
        s.core ||= 'arc';
        s.discovery = { at:battle.end, key:'arc', sector:battle.i+1, rank:ranks.arc };
        return;
    }
    if (!battle.boss && Object.keys(ranks).length && random() >= .15) return;
    const pool = Object.keys(cores).filter(key => (key !== 'arc' || battle.boss || ranks.arc) && (ranks[key] || 0) < 3);
    if (!pool.length) return;
    let roll = random() * pool.reduce((sum, key) => sum + cores[key][2], 0);
    const key = battle.boss && !ranks.arc ? 'arc' :
        pool.find(id => (roll -= cores[id][2]) < 0) || pool.at(-1);
    ranks[key] = (ranks[key] || 0) + 1;
    if (!s.core) s.core = key;
    s.discovery = { at: battle.end, key, sector: battle.i + 1, rank: ranks[key] };
}

export function deployedBuild() {
    return { doctrine: s.doctrine, core: s.core, rank: s.cores[s.core] || 0 };
}

export function buildMultiplier(m, a, b, at, crit) {
    if (!m.build) return 1;
    const { doctrine, core, rank } = m.build;
    const bonus = coreStrength(rank) / 100;
    const friendly = a.id[0] === 'A';
    const opening = at - m.start <= 5000;
    let factor = 1;
    const effects = [];
    if (!friendly) {
        if (core === 'armor' && b.hp < b.maxHp / 2) {
            factor -= bonus;
            effects.push(cores[core][0]);
        }
    } else {
        if (doctrine === 'swarm' && opening && a.type === 'fighter') factor *= 1.25;
        if (doctrine === 'siege' && !b.shield && ['frigate','dread'].includes(a.type)) factor *= 1.2;
        if (factor !== 1) effects.push(doctrines[doctrine][0]);
        const before = factor;
        if (core === 'plasma' && opening) factor *= 1 + bonus;
        if (core === 'prism' && b.shield) factor *= 1 + bonus * 2;
        if (core === 'nova' && crit) factor *= 1 + bonus * 4;
        if (before !== factor) effects.push(cores[core][0]);
    }
    if (effects.length && (!m.pulse || at - m.pulse.at >= 2000)) {
        const change = (friendly ? '+' : '') + Math.round((factor - 1) * 100);
        m.pulse = { at, text: effects.join(' + ') + ' · ' + change + (friendly ? '% shot damage' : '% incoming damage') };
    }
    return factor;
}
