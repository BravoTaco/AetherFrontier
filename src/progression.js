import { s } from './state.js?v=9.6.1';

export const equipmentSlots = ['Weapons', 'Armor', 'Utility'];
export const equipmentSets = {
    Vanguard: ['damage', 8],
    Bastion: ['hull', 10],
    Pioneer: ['loot', 20]
};
// Slot, set, stat and percent per rank.
export const modules = {
    lance: ['Pulse Lance',0,'Vanguard','damage',4],
    flak: ['Flak Battery',0,'Bastion','fighter',9],
    rail: ['Rail Array',0,'Pioneer','heavy',7],
    plates: ['Ceramic Plates',1,'Vanguard','hull',5],
    aegis: ['Aegis Field',1,'Bastion','shield',12],
    lattice: ['Alloy Lattice',1,'Pioneer','durability',3],
    relay: ['Strike Relay',2,'Vanguard','credits',15],
    pump: ['Flux Pump',2,'Bastion','aether',15],
    rig: ['Salvage Rig',2,'Pioneer','ore',15],
    burst: ['Arc Battery',0,'Vanguard','damage',3],
    ward: ['Ion Ward',1,'Bastion','shield',8]
};
export const relicTraits = {
    burst: 'Elite routes in regions 1, 3, 5 · Arc to a second enemy every 4s',
    ward: 'Elite routes in regions 2, 4, 6 · Restore 12% shields every 5s'
};
export const statLabels = { damage:'damage', fighter:'fighter damage', heavy:'frigate and dread damage',
    hull:'hull', shield:'shields', durability:'hull and shields', credits:'credits', aether:'aether', ore:'ore', loot:'all resources' };

export function workshop() {
    return s.workshop ??= { alloy:0, ranks:{}, spares:{}, slots:[null,null,null], crafted:0 };
}
export function moduleStats() {
    const w = s.workshop;
    const stats = { damage:0, hull:0, shield:0, fighter:0, heavy:0, durability:0, credits:0, aether:0, ore:0, loot:0 };
    if (!w) return stats;
    const sets = [];
    for (const id of w.slots) {
        if (!id) continue;
        const [,,set,stat,value] = modules[id];
        stats[stat] += value * w.ranks[id];
        const socket=w.sockets?.[id];
        if (socket) stats[socket] += socketBonuses[socket];
        if (relicTraits[id]) stats[id] = true;
        sets.push(set);
    }
    if (sets.length === 3 && new Set(sets).size === 1) {
        stats.set = sets[0];
        const [stat,value] = equipmentSets[stats.set];
        stats[stat] += value;
    }
    return stats;
}
export function moduleBuffs(b, type, stats) {
    const extra = type === 'fighter' ? stats.fighter : ['frigate','dread'].includes(type) ? stats.heavy : 0;
    return {damage:b.damage*(1+(stats.damage+extra)/100), hull:b.hull*(1+(stats.hull+stats.durability)/100),
        shield:b.shield*(1+(stats.shield+stats.durability)/100)};
}
export function victoryLoot(base, stats) {
    if (!stats) return base;
    const result = {...base};
    for (const resource of ['ore','aether','credits'])
        result[resource] += Math.ceil(base[resource]*(stats.loot+stats[resource])/100);
    return result;
}
export function receiveModule(id) {
    const w = workshop();
    if (!w.ranks[id]) w.ranks[id] = 1;
    else w.spares[id] = (w.spares[id] || 0) + 1;
}
export const socketBonuses = {damage:6, durability:7, loot:20};
export function socketModule(id,stat) {
    const w=workshop();
    if (!Object.hasOwn(socketBonuses,stat) || w.ranks[id]!==5) return false;
    w.sockets ??= {};
    if (!w.sockets[id]) {
        if (!(w.blueprints>=1 && w.fragments>=3 && w.alloy>=40)) return false;
        w.blueprints--; w.fragments-=3; w.alloy-=40;
    }
    w.sockets[id]=stat;
    return true;
}
export const maxModuleRank = 5;
export function craftPrice(id) {
    const w = workshop();
    return 10 * 2 ** ((w.ranks[id] || 0) + (w.spares[id] || 0));
}
export function modifyModule(id, action) {
    if (!Object.hasOwn(modules,id)) return false;
    const w = workshop(), slot = modules[id][1], rank = w.ranks[id] || 0;
    if (action === 'equip' && rank) w.slots[slot] = w.slots[slot] === id ? null : id;
    else if (action === 'craft' && (!relicTraits[id] || rank) && rank + (w.spares[id] || 0) < maxModuleRank && w.alloy >= craftPrice(id)) {
        w.alloy -= craftPrice(id);
        receiveModule(id);
        w.crafted++;
    } else if (action === 'fuse' && rank && rank < maxModuleRank && w.spares[id]) {
        w.spares[id]--;
        w.ranks[id]++;
    } else if (action === 'recycle' && w.spares[id]) {
        w.spares[id]--;
        w.alloy += 4;
    } else return false;
    return true;
}

export function recordBattle(m) {
    const p = s.records ??= { destroyed:0, bosses:0, silent:0, streak:0, best:0, clears:0, intact:0 };
    p.destroyed += m.enemies.reduce((n,u)=>n+(u.hp<=0 ? u.weight : 0),0);
    if (m.result !== 'win') { p.streak=0; return; }
    p.best = Math.max(p.best, ++p.streak);
    if (m.challenge) p.clears++;
    if (m.allies.every(u=>u.hp>0)) p.intact++;
    if (m.boss) {
        p.bosses++;
        if (!m.commandUsed) p.silent++;
    }
    const w = workshop();
    if (m.i>=19) {
        if (m.boss) w.blueprints=(w.blueprints||0)+1;
        if (m.expedition || m.patrol?.elite) w.fragments=(w.fragments||0)+(m.expedition?.elite?3:1);
    }
    w.alloy += m.boss ? 3 : 1;
    // Stable drops for saved and replayed battles.
    const roll = Math.imul(m.start ^ (m.start >>> 16) ^ s.kills, 0x85ebca6b) >>> 0;
    if (s.kills === 1 || m.boss || roll % 10 === 0) {
        const keys = Object.keys(modules).filter(id=>!relicTraits[id]);
        const id = keys[(roll >>> 8) % keys.length];
        w.latest = { id, spare:!!w.ranks[id], sector:m.i+1 };
        receiveModule(id);
    }
}

// Repeatable orders use cumulative totals so offline progress is retained.
export const orders = {
    patrol:['Patrol duty','Win battles',5,4,()=>s.kills],
    rescue:['Safe passage','Win with all formations alive',4,3,()=>s.records?.intact],
    push:['Pathfinder','Win sector challenges',2,5,()=>s.records?.clears],
    aid:['First responder','Complete encounter objectives',2,10,()=>s.contractWins]
};
export const medals = {
    first:['First blood','Destroy enemy ships',100,10,()=>s.records?.destroyed],
    streak:['Untouchable','Win consecutive battles',10,10,()=>s.records?.best],
    silent:['Silent commander','Win a boss fight without commands',1,12,()=>s.records?.silent],
    hunter:['Boss hunter','Win boss battles',10,20,()=>s.records?.bosses],
    smith:['Master engineer','Craft modules',9,15,()=>s.workshop?.crafted],
    admiral:['Fleet admiral','Own ships',1000,25,()=>1+s.fighter+s.frigate+s.dread],
    frontier:['Deep space','Reach sector',25,30,()=>s.highest+1],
    conqueror:['Galactic conqueror','Reach sector',60,60,()=>s.highest+1]
};
export function goalStatus(id) {
    const repeat = Object.hasOwn(orders,id);
    const [,,target,reward,get] = repeat ? orders[id] : medals[id];
    const taken = s.claims?.[id] || 0;
    const total = get() || 0;
    const ready = Math.max(0,(repeat ? Math.floor(total/target) : Math.min(1,Math.floor(total/target))) - taken);
    return { done:!repeat && taken>0, current:Math.min(target,total-(repeat ? taken*target : 0)), target, ready, payout:ready*reward };
}
export function claimGoal(id) {
    if (!Object.hasOwn(orders,id) && !Object.hasOwn(medals,id)) return 0;
    const { ready, payout } = goalStatus(id);
    if (!ready) return 0;
    s.claims ??= {};
    s.claims[id] = (s.claims[id] || 0) + ready;
    workshop().alloy += payout;
    return payout;
}
