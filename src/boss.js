// Regional boss moves share one telegraph and use the same clock as combat.
import { alive, health } from './fleet.js?v=9.6.1';

const windupMs = 2000;
const protocols = [
    null,
    { name: 'Sensor veil', hint: 'Use Overcharge to cut through the veil.', kind: 'veil', duration: 4000 },
    { name: 'Relic lance', hint: 'Use Shield Pulse before the lance fires.', kind: 'lance', duration: 0 },
    { name: 'Corruption surge', hint: 'Use Barrage to disrupt the shield surge.', kind: 'surge', duration: 4000 },
    { name: 'Gravity shear', hint: 'Use Shield Pulse to protect your shields.', kind: 'shear', duration: 0 },
    { name: 'Core lockdown', hint: 'Target heavy ships to break the core formation.', kind: 'lockdown', duration: 4000 }
];

export function bossProtocol(sector) {
    return protocols[Math.min(protocols.length - 1, Math.floor(sector / 10))];
}

export function stepBossMove(m, at) {
    if (!m.boss) return;
    const protocol = bossProtocol(m.i);
    if (!protocol) return;
    if (!m.bossMove) {
        if (health(m.enemies) <= .65 && alive(m.enemies).length > 0)
            m.bossMove = { readyAt: at + windupMs, endsAt: at + windupMs + protocol.duration, resolved: false, disrupted: false };
        return;
    }
    const move = m.bossMove;
    if (move.resolved || move.disrupted || at < move.readyAt) return;
    move.resolved = true;
    if (protocol.kind === 'surge') {
        for (const u of alive(m.enemies)) {
            const shieldBefore = u.shield;
            u.shield = Math.min(u.maxShield, u.shield + u.maxShield * .35);
            if (u.shield > shieldBefore)
                m.events.push({ kind: 'shieldRestore', b: u.id, at, shieldBefore, shieldAfter: u.shield });
        }
    } else if (protocol.kind === 'lance' || protocol.kind === 'shear') {
        const guarded = at < m.braceUntil;
        for (const u of alive(m.allies)) {
            if (protocol.kind === 'lance')
                u.hp = Math.min(u.hp, Math.max(.01, u.hp - u.maxHp * (guarded ? .025 : .12)));
            else
                u.shield = Math.max(0, u.shield - u.maxShield * (guarded ? .08 : .55));
        }
        if (guarded) move.disrupted = true;
    }
}

export function disruptBossSurge(m, at) {
    const move = m.bossMove;
    if (!move || move.disrupted || at >= move.endsAt || bossProtocol(m.i)?.kind !== 'surge') return false;
    move.disrupted = true;
    return true;
}

export function bossShotMultiplier(m, a, b, at, stance) {
    const move = m.bossMove;
    if (!move?.resolved || move.disrupted || at >= move.endsAt || a.id[0] !== 'A') return 1;
    switch (bossProtocol(m.i)?.kind) {
        case 'veil': return at < m.boostUntil ? 1 : .65;
        case 'surge': return .8;
        case 'lockdown': return stance === 'heavy' || b.type === 'dread' ? 1 : .65;
        default: return 1;
    }
}

export function bossMoveStatus(m, at) {
    if (!m.boss || m.result) return '';
    const protocol = bossProtocol(m.i);
    if (!protocol) return '';
    const move = m.bossMove;
    if (!move) return protocol.name + ' at 65% enemy health · ' + protocol.hint;
    if (move.disrupted) return protocol.name + ' disrupted';
    if (at < move.readyAt)
        return protocol.name + ' in ' + Math.ceil((move.readyAt - at) / 1000) + 's · ' + protocol.hint;
    if (at < move.endsAt) return protocol.name + ' active · ' + protocol.hint;
    return protocol.name + (protocol.duration ? ' ended' : ' fired');
}

export function bossCounter(m, at, cooldowns) {
    const move = m.bossMove;
    if (!m.boss || m.result || !move || move.disrupted || at >= move.endsAt) return null;
    const kind = bossProtocol(m.i)?.kind;
    const key = { veil: 'boost', lance: 'brace', shear: 'brace', surge: 'barrage' }[kind];
    if (!key) return null;
    const active = at >= move.readyAt;
    const deadline = active ? move.endsAt : move.readyAt;
    const remaining = deadline - at;
    const ready = cooldowns[key] || 0;
    const covered = key === 'brace' && m.braceUntil > move.readyAt ||
        key === 'boost' && m.boostUntil >= move.endsAt;
    const label = covered ? 'Covered' : ready <= at ? 'Use now' :
        ready < deadline ? 'In time' : ready < move.endsAt ? 'After onset' : 'Too late';
    return { key, label, active, seconds: (Math.ceil(remaining / 100) / 10).toFixed(1),
        fraction: remaining / (active ? move.endsAt - move.readyAt : windupMs) };
}
