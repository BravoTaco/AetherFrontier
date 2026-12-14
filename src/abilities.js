// Commander abilities and cooldowns.
import { s } from './state.js';
import { STEP } from './config.js';
import { alive, power } from './fleet.js';
import { launch } from './combat.js';
import { say } from './dom.js';
export function ability(k, now) {
    let m = s.mission;
    if (!m || m.result || now < (s.cooldowns[k] || 0))
        return;
    let cd = { boost: 22000, brace: 20000, barrage: 28000 }[k];
    s.cooldowns[k] = now + cd;
    if (k === 'boost') {
        m.boostUntil = now + 5000;
        say('Weapons overcharged for 5 seconds.');
    }
    else if (k === 'brace') {
        m.braceUntil = now + 5000;
        for (let a of alive(m.allies))
            a.shield = Math.min(a.maxShield, a.shield + a.maxShield * .55);
        say('Shields restored; incoming damage reduced for 5 seconds.');
    }
    else {
        let a = alive(m.allies)[0];
        let targets = alive(m.enemies);
        if (a)
            for (let b of targets)
                launch(m, a, b, power() * .13 / targets.length, now, 'barrage', m.next + STEP);
        say('Orbital barrage deployed.');
    }
}
