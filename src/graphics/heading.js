// Frame-rate independent, visual-only steering for non-flanking spacecraft.
import { clamp, T } from './math.js?v=9.5.8';
const TURN_PROFILES = {
    flagship: { rate: 65 * Math.PI / 180, response: 5 },
    frigate: { rate: 65 * Math.PI / 180, response: 5 },
    dread: { rate: 30 * Math.PI / 180, response: 3 }
};
export function angleDelta(from, to) {
    return ((to - from + Math.PI) % T + T) % T - Math.PI;
}
export function steerHeading(from, to, type, seconds) {
    const profile = TURN_PROFILES[type];
    if (!profile) return to;
    const dt = clamp(seconds, 0, .1);
    const delta = angleDelta(from, to);
    const step = delta * -Math.expm1(-profile.response * dt);
    return from + clamp(step, -profile.rate * dt, profile.rate * dt);
}
export function updateCombatHeadings(positions, map, events, history, dt) {
    // Only firing events represent aim; splash impacts are not target changes.
    const shots = new Map();
    for (const e of events) if (e.flight) shots.set(e.a, e);
    for (const a of positions) {
        const steered = Boolean(TURN_PROFILES[a.type]);
        const previous = history.get(a.id) ?? a.angle;
        if (steered) a.angle = previous;
        if (a.hp <= 0) continue;
        const shot = steered ? shots.get(a.id) : [...events].reverse().find(e => e.a === a.id);
        const b = (shot && (!steered || map[shot.b]?.hp > 0) && map[shot.b]) ||
            positions.find(v => v.id[0] !== a.id[0] && v.hp > 0);
        if (b) {
            const aim = Math.atan2(b.y - a.y, b.x - a.x);
            // Preserve the formation-facing arc instead of making capital ships spin 180°.
            const desired = (a.d < 0 ? Math.PI : 0) +
                clamp(Math.atan2(b.y - a.y, Math.abs(b.x - a.x)), -.5, .5) * a.d;
            if (!a.flanking) a.angle = steered ? steerHeading(previous, desired, a.type, dt) : desired;
            a.turret = steered ? angleDelta(a.angle, aim) : aim - a.angle;
        }
        if (steered) history.set(a.id, a.angle);
    }
}
