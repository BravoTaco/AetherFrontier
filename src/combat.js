import { farmPlan, settleFarm, preferredFarm } from './farming.js';
import { expeditionAt, stepExpedition, settleExpedition, battleSpoils } from './exploration.js';
import { recordBattle, moduleStats } from './progression.js';
import { resolveSignal } from './signals.js?v=9.6.1-galaxy';
import { awardCore, deployedBuild, buildMultiplier, coreStrength } from './loadout.js?v=9.6.1-galaxy';
// Battle lifecycle, targeting, projectile scheduling and damage resolution.
import { s } from './state.js?v=9.6.1';
import { STEP, MIN_BATTLE, MAX_BATTLE, VICTORY_MS, foe } from './config.js?v=9.6.1';
import { unit, group, hostileFleet, normalizeFleet, engineeringScale, legacyPower, applyShipResearch, alive, total, health } from './fleet.js?v=9.6.1-galaxy';
import { fmt, say } from './dom.js?v=9.6.1';
import { stepBossMove, bossShotMultiplier, stepRegionalTrait } from './boss.js?v=9.6.1-signals';
// Spread heavy formations across their full reload cycle, not the three
// shared start slots used by light craft. Keep the same damage and cooldown.
export function scheduleOpeningFire(units, at, sector) {
    for (const u of units) u.next = at + 1000 + (Number(u.id.slice(1)) % 3) * STEP;
    for (const type of ['frigate', 'dread']) {
        const group = units.filter(u => u.type === type);
        if (!group.length) continue;
        const slots = Math.max(1, Math.round(group[0].cd / STEP));
        const phase = (sector + (group[0].id[0] === 'E' ? 1 : 0) + (type === 'dread' ? 2 : 0)) % slots;
        for (const [index, u] of group.entries()) {
            const offset = group.length >= slots ? index % slots : Math.floor(index * slots / group.length);
            u.next = at + 1000 + ((offset + phase) % slots) * STEP;
        }
    }
}
export function startBattle(at, challenge = false, target = null, expedition = null) {
    s.mission = createBattle(at,challenge,target,expedition);
    if (s.mission.contract) s.signal = null;
}
export function createBattle(at,challenge,target,expedition) {
    let i = expedition ? expedition.i : challenge ? (Number.isInteger(target) ? target : s.highest + 1) : s.sector;
    let boss = (i + 1) % 5 === 0;
    const mult = engineeringScale(s.research);
    const patrol = challenge || expedition ? null : farmPlan(i);
    let allies = [unit('flagship', 1, 0, false, mult)];
    for (let [key, type, limit] of [['fighter', 'fighter', 14], ['frigate', 'frigate', 10], ['dread', 'dread', 6]])
        for (let w of group(s[key], limit))
            allies.push(unit(type, w, allies.length, false, mult));
    let ep = expedition?.power ?? foe(i).power * (i === 0 ? .68 : 1);
    if (patrol?.elite) ep=Math.ceil(ep*1.2);
    let enemies = hostileFleet(i, ep);
    normalizeFleet(allies, legacyPower());
    const gear = moduleStats();
    applyShipResearch(allies, gear);
    normalizeFleet(enemies, ep);
    scheduleOpeningFire(allies, at, i);
    scheduleOpeningFire(enemies, at, i);
    const contract = challenge && s.signal?.accepted ? s.signal : null;
    return { patrol, expedition, gear, contract, build: deployedBuild(), i, challenge, boss, start: at, next: at + STEP, allies, enemies, events: [], pending: [], result: null, end: at + MAX_BATTLE, boostUntil: 0, braceUntil: 0, phase: 1 };
}
export function damage(m, a, b, amount, at, kind, splash = false) {
    if (b.hp <= 0 || amount <= 0)
        return;
    let before = b.hp + b.shield;
    const shieldBefore = b.shield, hullBefore = b.hp;
    let shield = Math.min(b.shield, amount);
    b.shield -= shield;
    b.hp = Math.max(0, b.hp - (amount - shield));
    b.hit = at;
    b.crit = kind === 'crit';
    if (b.hp <= 1e-8) {
        b.hp = 0;
        b.shield = 0;
        b.dead = at;
        a.destroyed = (a.destroyed || 0) + b.weight;
    }
    let actual = Math.max(0, before - b.hp - b.shield);
    a.dealt = (a.dealt || 0) + actual;
    let hit = m.events.find(e => e.kind === 'impact' && e.b === b.id && e.at === at);
    const shieldBroken = shieldBefore > 0 && b.shield === 0 && shield > 0;
    const hullDamage = hullBefore - b.hp;
    if (hit) {
        hit.amount += actual;
        hit.hullDamage = (hit.hullDamage ?? 0) + hullDamage;
        hit.shieldDamage = (hit.shieldDamage ?? 0) + shield;
        hit.shieldBefore ??= shieldBefore;
        hit.shieldAfter = b.shield;
        // Prefer an actual direct shield strike over an incidental splash hit.
        if (shield > 0 && (!hit.shieldSource || (hit.shieldSplash && !splash))) {
            hit.shieldSource = a.id;
            hit.shieldSplash = splash;
        }
        if (shieldBroken) {
            hit.shieldBroken = true;
            hit.breakSource = a.id;
        }
        hit.shield = hit.shield || shield > 0;
        hit.crit = hit.crit || kind === 'crit';
        hit.splash = hit.splash && splash;
    }
    else
        m.events.push({ a: a.id, b: b.id, at, amount: actual, kind: 'impact', shield: shield > 0, crit: kind === 'crit', splash,
            shieldBefore, shieldAfter: b.shield, shieldDamage: shield, hullDamage, shieldBroken,
            shieldSource: shield > 0 ? a.id : null, shieldSplash: splash, breakSource: shieldBroken ? a.id : null });
}
export function launch(m, a, b, d, at, kind, due = at + STEP) {
    if (m.expedition?.region === 4) due += STEP;
    if (m.expedition?.region === 5 && a.id[0] === 'E') d *= 1.2;
    m.pending ??= [];
    let shot = { a: a.id, b: b.id, at, due, amount: d, kind, shield: b.shield > 0, flight: true };
    m.pending.push(shot);
    m.events.push(shot);
}
export function resolveShots(m, at) {
    let units = Object.fromEntries([...m.allies, ...m.enemies].map(u => [u.id, u]));
    let due = (m.pending || []).filter(e => e.due <= at);
    m.pending = (m.pending || []).filter(e => e.due > at);
    for (let e of due) {
        let a = units[e.a];
        let b = units[e.b];
        if (!a || !b)
            continue;
        let op = a.id[0] === 'A' ? m.enemies : m.allies;
        let d = e.amount;
        if (e.kind === 'barrage') {
            damage(m, a, b, d, at, e.kind);
            continue;
        }
        let primary = Math.min(d * .7, b.hp + b.shield);
        damage(m, a, b, primary, at, e.kind);
        let list = alive(op);
        let pool = total(list, 'hp') + total(list, 'shield');
        if (pool > 0)
            for (let u of list)
                damage(m, a, u, Math.min(u.hp + u.shield, (d - primary) * (u.hp + u.shield) / pool), at, e.kind, u !== b);
    }
}
export function target(a, opponents, m) {
    let list = alive(opponents);
    if (!list.length)
        return null;
    let stance = a.id[0] === 'A' ? s.stance : 'heavy';
    if (stance === 'focus')
        return list.reduce((x, y) => x.hp + x.shield < y.hp + y.shield ? x : y);
    if (stance === 'heavy')
        return list.reduce((x, y) => x.p * (.45 + .55 * (x.hp / x.maxHp)) > y.p * (.45 + .55 * (y.hp / y.maxHp)) ? x : y);
    return list[(+a.id.slice(1) + Math.floor((m.next - m.start) / 2500)) % list.length];
}
export function stepBattle(m, at) {
    m.events = m.events.filter(e => e.at >= at - 1400);
    if (m.result)
        return;
    resolveShots(m, at);
    stepExpedition(m, at);
    stepLoadout(m, at);
    stepRegionalTrait(m, at);
    stepBossMove(m, at);
    if (m.boss && m.phase === 1 && health(m.enemies) < .5) {
        m.phase = 2;
        m.events.push({ kind: 'phase', at });
    }
    let own = alive(m.allies).length;
    let enemy = alive(m.enemies).length;
    if (!enemy || !own || at - m.start >= MAX_BATTLE) {
        m.resolvedAt = at;
        m.result = !enemy && own ? 'win' : 'loss';
        m.pending = [];
        m.end = Math.max(at + (m.result === 'win' ? VICTORY_MS : 1000), m.start + MIN_BATTLE);
        return;
    }
    for (let a of [...alive(m.allies), ...alive(m.enemies)]) {
        if (at < a.next)
            continue;
        let friendly = a.id[0] === 'A';
        let op = friendly ? m.enemies : m.allies;
        let b = target(a, op, m);
        if (!b)
            continue;
        let n = Math.floor((at - m.start) / 500) + (+a.id.slice(1)) * 7 + m.i * 3 + (friendly ? 0 : 5);
        let crit = n % 11 === 0;
        let d = a.damage * (crit ? 1.25 : 1) * (friendly && at < m.boostUntil ? (m.overchargeMultiplier ?? 1.65) : 1) * (!friendly && m.phase === 2 ? 1.15 : 1) * (!friendly && at < m.braceUntil ? .55 : 1) * (.65 + .35 * a.hp / a.maxHp);
        if (m.i>=19 && friendly && a.type==='frigate' && b.shield>0) d*=1.45;
        if (m.i>=19 && !friendly && b.type==='fighter') d*=.75;
        const factor = buildMultiplier(m, a, b, at, crit);
        launch(m, a, b, d * factor * bossShotMultiplier(m, a, b, at, s.stance), at, crit ? 'crit' : a.type);
        a.next = at + a.cd;
    }
}
export function finish(m, at) {
    let f = battleSpoils(m.i,m.gear,m.expedition,m.patrol);
    if (!m.expedition && !m.challenge) settleFarm(m,at);
    if (m.result === 'win') {
        s.ore += f.ore;
        s.aether += f.aether;
        s.credits += f.credits;
        s.xp += 30 + m.i * 10;
        s.kills++;
        awardCore(m);
        if (!m.expedition && !m.challenge) {
            s.battleSeconds = s.battleSeconds * .7 + (at - m.start) / 1000 * .3;
        }
        if (m.challenge) {
            s.sector = preferredFarm(m);
            s.highest = Math.max(s.highest, m.i);
            s.unlocked = s.highest;
            if (m.commandUsed && !s.assistedFarms.includes(m.i))
                s.assistedFarms.push(m.i);
            say('CHALLENGE WON · Sector ' + (m.i + 1) + ' unlocked. +' + fmt(f.ore) + ' ore · +' + fmt(f.aether) + ' Aether · +' + fmt(f.credits) + ' credits · +' + fmt(30 + m.i * 10) + ' XP' + ' · Farming Sector ' + (s.sector+1));
        }
        else
            say('Victory! +' + fmt(f.ore) + ' ore · +' + fmt(f.aether) + ' Aether · +' + fmt(f.credits) + ' credits · +' + fmt(30 + m.i * 10) + ' XP');
    }
    else {
        s.losses++;
        if (!m.expedition && !m.challenge && !m.patrol?.elite && s.sector > 0)
            s.sector--;
        say((m.challenge ? 'Challenge failed.' : 'Defeat.') + ' Fleet repaired. ' +
            (s.queued ? 'Preparing the queued challenge.' : 'Auto-farming Sector ' + ((s.farmTarget ?? s.sector) + 1) + '.'));
    }
    recordBattle(m);
    settleExpedition(m);
    resolveSignal(m, at);
    let challenge = !!s.queued;
    let target = Number.isInteger(s.challengeTarget) ? s.challengeTarget : s.highest + 1;
    s.queued = false;
    s.challengeTarget = null;
    if (!challenge && Number.isInteger(s.farmTarget)) {
        s.sector = s.farmTarget;
        s.farmTarget = null;
    }
    const side = !challenge && s.expeditionTarget <= s.highest ? expeditionAt(s.expeditionTarget,s.eliteRoute) : null;
    s.expeditionTarget = null;
    s.eliteRoute=false;
    startBattle(at, challenge && target > s.highest, target, side);
}

function stepLoadout(m, at) {
    if (!m.build) return;
    const { core, rank, doctrine } = m.build;
    const elapsed = at - m.start;
    const allies = alive(m.allies);
    const enemies = alive(m.enemies);
    if (!allies.length || !enemies.length) return;
    const fortress = doctrine === 'fortress' && elapsed === 5000;
    const siphon = core === 'siphon' && elapsed % 4000 === 0;
    const ward = m.gear?.ward && elapsed % 5000 === 0;
    if (ward || fortress || siphon) {
        for (const u of allies) {
            const shieldBefore = u.shield;
            u.shield = Math.min(u.maxShield, u.shield + u.maxShield * ((fortress ? .25 : 0)+(siphon ? coreStrength(rank)/100 : 0)+(ward ? .12 : 0)));
            if (u.shield > shieldBefore) {
                m.events.push({ kind: 'shieldRestore', b: u.id, at, shieldBefore, shieldAfter: u.shield });
                m.pulse = { at, text: ward ? 'Ion Ward · Shields restored' : fortress ? 'Fortress · Shields restored' : 'Flux Siphon · Shields restored' };
            }
        }
    }
    if (m.gear?.burst && elapsed%4000===0 && enemies.length>1) {
        const [a,b] = enemies;
        const dps=allies.reduce((sum,u)=>sum+u.damage*1000/u.cd,0);
        m.events.push({kind:'arc',a:a.id,b:b.id,at});
        damage(m,allies[0],b,dps*.45,at,'arc');
        m.pulse={at,text:'Arc Battery · Secondary strike'};
    }
    if (core !== 'arc' || elapsed % 3000 !== 0) return;
    const source = allies[0];
    const dps = allies.reduce((sum, u) => sum + u.damage * 1000 / u.cd, 0);
    const first = target(source, enemies, m);
    const chain = [first, ...enemies.filter(u => u !== first).slice(0, 2)];
    let previous = source;
    for (const u of chain) {
        m.events.push({ kind: 'arc', a: previous.id, b: u.id, at });
        damage(m, source, u, dps * coreStrength(rank) / 50, at, 'arc');
        previous = u;
    }
    m.pulse = { at, text: 'Storm Reactor · ' + chain.length + (chain.length === 1 ? ' strike' : ' strikes') };
}
