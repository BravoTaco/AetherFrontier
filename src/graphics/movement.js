import { visualFormationLayout } from './visual-fleet.js?v=9.6.0';
// Seeded visual fighter routes and slower frigate approaches.
import { classes } from '../config.js?v=9.6.0';
import { W, H, T, clamp, mix, rnd } from './math.js?v=9.6.0';
import { arrivalPose } from './transit.js?v=9.6.0';
let routeEpoch = null;
let routeCache = new Map();
function fighterRoute(age, i, e, formationX, formationY, epoch) {
    if (routeEpoch !== epoch) {
        routeEpoch = epoch;
        routeCache.clear();
    }
    const key = (e ? 'E' : 'A') + i;
    const d = e ? -1 : 1;
    let r = routeCache.get(key);
    if (!r) {
        let seed = ((epoch | 0) ^ Math.imul(i + 1, 2654435761) ^ (e ? 0x6a09e667 : 0xbb67ae85)) >>> 0;
        const random = () => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 4294967296;
        };
        const pts = [{ x: formationX, y: formationY, t: 0 }];
        const push = (x, y, speed) => {
            x = e ? W - x : x;
            x = Math.max(20, Math.min(W - 20, x));
            y = Math.max(20, Math.min(H - 20, y));
            let a = pts[pts.length - 1];
            pts.push({ x, y, t: a.t + Math.max(.48, Math.hypot(x - a.x, y - a.y) / speed) });
        };
        let side = random() < .5 ? -1 : 1;
        push(W * (.42 + random() * .12), H * (side < 0 ? .13 + random() * .16 : .71 + random() * .16), 75 + random() * 85);
        while (pts[pts.length - 1].t < 75) {
            // Ingress, fast strafing pass through the enemy flank, hard break, reposition.
            let edge = side < 0 ? .12 + random() * .22 : .66 + random() * .22;
            push(W * (.65 + random() * .24), H * edge, 90 + random() * 100);
            push(W * (.72 + random() * .20), H * (side < 0 ? .39 + random() * .28 : .33 + random() * .28), 85 + random() * 95);
            let exitSide = random() < .52 ? -side : side;
            push(W * (.48 + random() * .25), H * (exitSide < 0 ? .09 + random() * .20 : .71 + random() * .20), 95 + random() * 110);
            side = random() < .65 ? exitSide : -exitSide;
            push(W * (.30 + random() * .22), H * (side < 0 ? .12 + random() * .24 : .64 + random() * .24), 55 + random() * 65);
        }
        r = pts;
        routeCache.set(key, r);
    }
    let t = Math.max(0, Math.min(age, r[r.length - 1].t - .0001));
    let j = 0;
    while (j < r.length - 2 && r[j + 1].t < t)
        j++;
    let a = r[j];
    let b = r[j + 1];
    let p = r[Math.max(0, j - 1)];
    let n = r[Math.min(r.length - 1, j + 2)];
    let u = (t - a.t) / (b.t - a.t);
    let v = 1 - u;
    const bx = x => Math.max(20, Math.min(W - 20, x));
    const by = y => Math.max(20, Math.min(H - 20, y));
    let c1 = { x: bx(a.x + (b.x - p.x) * .17), y: by(a.y + (b.y - p.y) * .17) };
    let c2 = { x: bx(b.x - (n.x - a.x) * .17), y: by(b.y - (n.y - a.y) * .17) };
    let x = v * v * v * a.x + 3 * v * v * u * c1.x + 3 * v * u * u * c2.x + u * u * u * b.x;
    let y = v * v * v * a.y + 3 * v * v * u * c1.y + 3 * v * u * u * c2.y + u * u * u * b.y;
    let dx = 3 * v * v * (c1.x - a.x) + 6 * v * u * (c2.x - c1.x) + 3 * u * u * (b.x - c2.x);
    let dy = 3 * v * v * (c1.y - a.y) + 6 * v * u * (c2.y - c1.y) + 3 * u * u * (b.y - c2.y);
    return { x, y, angle: Math.hypot(dx, dy) > .01 ? Math.atan2(dy, dx) : (e ? Math.PI : 0), phase: t + i * .73 };
}
function frigateRoute(age, i, e, x0, y0, epoch) {
    let d = e ? -1 : 1;
    let seed = (epoch | 0) + i * 179 + (e ? 801 : 0);
    let r = j => rnd(seed + j * 37);
    let delay = .25 + r(1) * .9;
    let travel = 4.5 + r(2) * 2.4;
    let reach = 69 + r(3) * 29;
    let phase = r(4) * T;
    let period = 6.5 + r(5) * 4;
    let tt = Math.max(0, age - delay);
    let p = clamp(tt / travel);
    let smooth = p * p * (3 - 2 * p);
    let w = tt * T / period + phase;
    let drift = (Math.sin(w) - Math.sin(phase)) * 8 * smooth;
    let side = (Math.sin(w * .78 + phase) - Math.sin(phase * 1.78)) * 13 * smooth;
    return { x: x0 + d * (reach * smooth + drift), y: Math.max(28, Math.min(H - 28, y0 + side)), phase: w, advancing: p < 1 };
}
export function position(u, m, t, quality) {
    let e = u.id[0] === 'E';
    let arr = (e ? m.enemies : m.allies).filter(v => v.type === u.type);
    let i = arr.findIndex(v => v.id === u.id);
    let d = e ? -1 : 1;
    let fast = u.type === 'fighter';
    let age = Math.max(0, t);
    // Freeze every destroyed hull at its final position, including capital ships.
    if (u.hp <= 0 && u.dead) age = Math.min(age, Math.max(0, (u.dead - m.start) / 1000));
    let w = age * (fast ? 1.4 : u.type === 'frigate' ? .8 : .32) + i * 2.1 + (e ? 1 : 0);
    let move = quality === 'calm' ? .15 : 1;
    let rows = arr.length > 8 ? Math.ceil(arr.length / 2) : arr.length;
    let cols = arr.length > 8 ? 2 : 1;
    let col = Math.floor(i / rows);
    let row = i % rows;
    let n = Math.min(rows, arr.length - col * rows);
    let base = { flagship: 25, dread: 65, frigate: 120, fighter: 177 }[u.type];
    let x = base + (cols === 2 ? (col - .5) * 27 : 0);
    let y = 47 + (row + .5) * 218 / n + (cols === 2 ? (col - .5) * 7 : 0);
    let k = classes[u.type].scale * (m.allies.length + m.enemies.length > 32 ? .62 : m.allies.length + m.enemies.length > 15 ? .75 : .9);
    if (m.visualFleet) {
        const layout = visualFormationLayout(u.type,i,arr.length,m.allies.length+m.enemies.length);
        x=layout.x; y=layout.y; k=classes[u.type].scale*layout.scale;
    }
    if (u.type === 'flagship')
        y = 150;
    if (e)
        x = W - x;
    const formation = {x,y};
    if (fast) {
        let route = fighterRoute((u.hp <= 0 && u.dead ? Math.max(0, Math.min(age, (u.dead - m.start) / 1000)) : age) * (quality === 'calm' ? .75 : 1), i, e, x, y, m.start);
        return arrivalPose(u, { ...u, ...route, k, d, flanking: true }, formation, age, quality);
    }
    if (u.type === 'frigate') {
        let ft = u.hp <= 0 && u.dead ? Math.max(0, Math.min(age, (u.dead - m.start) / 1000)) : age;
        return arrivalPose(u, { ...u, ...frigateRoute(ft, i, e, x, y, m.start), k, d, angle: e ? Math.PI : 0 }, formation, age, quality);
    }
    else {
        x += d * move * 4 * Math.sin(w);
        y += move * 3 * Math.cos(w);
    }
    return arrivalPose(u, { ...u, x, y, k, angle: e ? Math.PI : 0, phase: w, d }, formation, age, quality);
}
