// Advance production and combat on a common timeline, including offline time.
import { s } from './state.js?v=9.6.1';
import { STEP } from './config.js?v=9.6.1';
import { produce } from './economy.js?v=9.6.1';
import { startBattle, stepBattle, finish } from './combat.js?v=9.6.1-workshop';
export function advance(from, to) {
    if (!s.mission || !s.mission.allies)
        startBattle(from);
    while (true) {
        let m = s.mission;
        let at = m.result ? m.end : m.next;
        if (at > to)
            break;
        produce(Math.max(0, (at - from) / 1000));
        from = Math.max(from, at);
        if (m.result)
            finish(m, at);
        else {
            stepBattle(m, at);
            m.next = at + STEP;
        }
    }
    produce(Math.max(0, (to - from) / 1000));
}
export function catchup(from, to) {
    let elapsed = Math.max(0, to - from);
    let cap = 28800000;
    if (elapsed > cap) {
        let skip = elapsed - cap;
        from += skip;
        if (s.mission?.allies) {
            let m = s.mission;
            for (let k of ['start', 'resolvedAt', 'next', 'end', 'boostUntil', 'braceUntil'])
                if (m[k])
                    m[k] += skip;
            if (m.bossMove) {
                m.bossMove.readyAt += skip;
                m.bossMove.endsAt += skip;
            }
            for (let u of [...m.allies, ...m.enemies])
                for (let k of ['next', 'hit', 'dead'])
                    if (u[k])
                        u[k] += skip;
            for (let e of m.pending || []) {
                e.at += skip;
                e.due += skip;
            }
            m.events = [];
        }
    }
    advance(from, to);
}
