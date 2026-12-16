import { s, clock } from './state.js?v=9.6.1';
import { catchup } from './simulation.js?v=9.6.1-workshop';

export function liveRate(m, visible) {
    if (!visible || (s.normalBoss !== false && m?.boss && m.challenge)) return 1;
    return [2,4].includes(s.speed) ? s.speed : 1;
}

// Split at battle transitions so a queued boss starts at its chosen speed.
export function advanceLive(elapsed, visible) {
    while (elapsed > 0) {
        const rate = liveRate(s.mission, visible);
        const boundary = s.mission.result ? s.mission.end : s.mission.next;
        const step = visible && elapsed < 60000 ? Math.min(elapsed, Math.max(1, boundary - clock.last) / rate) : elapsed;
        const end = clock.last + step * rate;
        catchup(clock.last, end);
        clock.last = end;
        elapsed -= step;
    }
}

export function restoreTimeline(now) {
    const away = Math.max(0, now - (s.wallSaved ?? s.last));
    clock.last = s.last + away;
    catchup(s.last, clock.last);
    clock.wall = now;
    clock.visible = !document.hidden;
    return Math.min(28800, away / 1000);
}

export function displayTime() {
    return clock.last + Math.min(100, Math.max(0, Date.now() - clock.wall)) * liveRate(s.mission, clock.visible);
}
