// Commander abilities and cooldowns.
import { s } from './state.js?v=9.6.1';
import { STEP } from './config.js?v=9.6.1';
import { commandBuffs } from './research.js?v=9.6.1';
import { alive, power } from './fleet.js?v=9.6.1-galaxy';
import { launch } from './combat.js?v=9.6.1-galaxy';
import { say } from './dom.js?v=9.6.1';
import { disruptBossSurge } from './boss.js?v=9.6.1-signals';
export function ability(k, now) {
    let m = s.mission;
    if (!m || m.result || now < (s.cooldowns[k] || 0))
        return;
    let cd = { boost: 22000, brace: 20000, barrage: 28000 }[k];
    const buff = commandBuffs();
    s.cooldowns[k] = now + Math.round(cd * buff.cooldown);
    applyCommand(m,k,now,buff,say);
}
export function applyCommand(m,k,now,buff,notify) {
    m.commandUsed = true;
    if (k === 'boost') {
        m.boostUntil = now + 5000;
        m.overchargeMultiplier = buff.overcharge;
        notify('Weapons overcharged for 5 seconds.');
    }
    else if (k === 'brace') {
        m.braceUntil = now + 5000;
        for (let a of alive(m.allies)) {
            const before = a.shield;
            a.shield = Math.min(a.maxShield, a.shield + a.maxShield * buff.restore);
            if (a.shield > before) m.events.push({ kind: 'shieldRestore', b: a.id, at: now, shieldBefore: before, shieldAfter: a.shield });
        }
        notify('Shields restored; incoming damage reduced for 5 seconds.');
    }
    else {
        let a = alive(m.allies)[0];
        let targets = alive(m.enemies);
        if (a)
            for (let b of targets)
                launch(m, a, b, power() * buff.barrage / targets.length, now, 'barrage', m.next + STEP);
        notify(disruptBossSurge(m, now) ? 'Orbital Barrage disrupted the corruption surge.' : 'Orbital barrage deployed.');
    }
}
