// Canvas rendering, camera, visual quality and ship inspection.
import { s } from '../state.js';
import { $, fmt } from '../dom.js';
import { health } from '../fleet.js';
import { foe, VICTORY_MS } from '../config.js';
import { W, H, T, clamp, mix, rnd } from './math.js';
import { glow, line, poly } from './primitives.js';
import { position } from './movement.js';
import { ship, preloadShipSprites } from './ships.js';
import { weapon, destruction } from './effects.js';
import { background, stars } from './background.js';
const cv = $('battlefield');
const ctx = cv.getContext('2d');
cv.width = W * 2;
cv.height = H * 2;
let quality = 'high';
let damageLabels = 'auto';
let autoCamera = true;
let selected = null;
let positions = [];
let view = { z: 1, x: 0, y: 0 };
let scene = cv.parentElement;
let region = -1;
let bg = document.createElement('canvas');
bg.width = W * 2;
bg.height = H * 2;
const bc = bg.getContext('2d');
function expand(on) {
    scene.classList.toggle('cinema-expanded', on);
    $('exitCinema').hidden = !on;
    document.body.style.overflow = on ? 'hidden' : '';
    if (!on)
        $('inspectFloat').hidden = true;
}
function inspect() {
    let a = positions.find(u => u.id === selected && u.hp > 0);
    let box = $('shipInspect');
    let f = $('inspectFloat');
    box.hidden = !a;
    f.hidden = !a || !scene.classList.contains('cinema-expanded');
    if (!a)
        return;
    let name = { flagship: 'Flagship', fighter: 'Interceptor', frigate: 'Frigate', dread: 'Dreadnought' }[a.type];
    let hp = Math.round(a.hp / a.maxHp * 100);
    let sh = Math.round(a.shield / a.maxShield * 100);
    let str = `<strong>${a.id[0] === 'A' ? 'ALLIED' : 'HOSTILE'} · ${name}${a.weight > 1 ? ' ×' + a.weight : ''}</strong><div><small>${fmt(a.p)} power · ${a.type === 'frigate' ? (a.advancing ? 'Advancing · ' : 'Medium-range strafing · ') : ''}${{ flagship: 'Railgun', fighter: 'Pulse lasers', frigate: 'Plasma / missiles', dread: 'Ion / reactor beam' }[a.type]}</small></div><small>Hull ${hp}%</small><div class="health"><i style="width:${hp}%"></i></div><small>Shield ${sh}%</small><div class="health"><i style="width:${sh}%;background:#72c8ff"></i></div><div class="stats"><div><small>Damage dealt</small><br>${fmt(a.dealt || 0)}</div><div><small>Ships disabled</small><br>${fmt(a.destroyed || 0)}</div></div>`;
    box.innerHTML = str + '<small>Tap empty space to close.</small>';
    f.innerHTML = str;
}
let prev = 0;
let missionStart = -1;
let lastInspect = 0;
function frame(ms) {
    requestAnimationFrame(frame);
    if (ms - prev < (quality === 'high' ? 30 : 45))
        return;
    prev = ms;
    if ($("combat").hidden && !scene.classList.contains("cinema-expanded")) return;
    let wall = Date.now();
    let m = s.mission;
    if (!m)
        return;
    if (m.start !== missionStart) {
        missionStart = m.start;
        selected = null;
    }
    region = background(m.i, region, bc);
    let age = (wall - m.start) / 1000;
    let t = age;
    positions = [...m.allies, ...m.enemies].map(u => position(u, m, t, quality));
    let map = Object.fromEntries(positions.map(u => [u.id, u]));
    for (let a of positions) {
        let shot = [...m.events].reverse().find(e => e.a === a.id);
        let b = shot && map[shot.b] || positions.find(v => v.id[0] !== a.id[0] && v.hp > 0);
        if (b) {
            let angle = Math.atan2(b.y - a.y, b.x - a.x);
            a.angle = a.flanking ? a.angle : angle * .0 + (a.d < 0 ? Math.PI : 0) + clamp(Math.atan2(b.y - a.y, Math.abs(b.x - a.x)), -.5, .5) * a.d;
            a.turret = angle - a.angle;
        }
    }
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.drawImage(bg, 0, 0, W, H);
    for (let [x, y, a] of stars) {
        ctx.globalAlpha = .3 + a * .6;
        ctx.fillStyle = '#e0efff';
        let X = (x - (ms / 1000 * (.4 + a * 2)) % W + W) % W;
        ctx.fillRect(X, y, .5 + a * 1.2, .5 + a * 1.2);
        if (age < .8 && quality !== 'calm')
            line(ctx, X, y, X + 22 * (1 - age / .8), y, '#bceaff66', .7);
    }
    ctx.globalAlpha = 1;
    if (region === 0 || region === 3) {
        for (let j = 0; j < 12; j++) {
            let x = (rnd(j + 8) * W - ms * .006 * (1 + j % 3) % W + W) % W;
            let y = rnd(j + 60) * H;
            let r = 2 + rnd(j + 9) * 7;
            ctx.fillStyle = '#67748655';
            ctx.beginPath();
            for (let k = 0; k < 7; k++) {
                let ang = k * T / 7;
                let rr = r * (.7 + rnd(j * 7 + k) * .4);
                k ? ctx.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr) : ctx.moveTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr);
            }
            ctx.closePath();
            ctx.fill();
        }
    }
    let count = positions.length;
    let desired = autoCamera && quality !== 'calm' ? (count < 5 ? 1.03 : count < 12 ? .99 : count < 32 ? .95 : .92) : 1;
    let live = positions.filter(u => u.hp > 0);
    let focus = m.result === 'win' && live.length ? live.reduce((v, u) => v + u.x, 0) / live.length : W / 2;
    let shake = quality === 'high' && autoCamera ? m.events.some(e => wall - e.at < 200 && (e.kind === 'dread' || e.kind === 'barrage')) ? 1.6 : 0 : 0;
    view.z = mix(view.z, desired, .065);
    view.x = mix(view.x, W / 2 - focus * view.z, .08);
    view.y = mix(view.y, H / 2 - H / 2 * view.z, .08);
    if (!autoCamera) {
        view = { z: 1, x: 0, y: 0 };
    }
    ctx.save();
    ctx.translate(view.x + Math.sin(ms * .1) * shake, view.y + Math.cos(ms * .12) * shake);
    ctx.scale(view.z, view.z);
    if (quality !== 'calm')
        for (let a of live.filter((u, i) => quality === 'high' || i % 2 === 0)) {
            let col = a.id[0] === 'A' ? '#5affdf' : '#ff7f9d';
            ctx.save();
            ctx.translate(a.x, a.y);
            ctx.rotate(a.angle);
            for (let j of [-4, 4]) {
                let g = ctx.createLinearGradient(-70, 0, -12, 0);
                g.addColorStop(0, 'transparent');
                g.addColorStop(1, col + '66');
                ctx.strokeStyle = g;
                ctx.lineWidth = 2 * a.k;
                ctx.beginPath();
                ctx.moveTo(-70 * a.k, j);
                ctx.quadraticCurveTo(-35 * a.k, j + Math.sin(a.phase) * 8, -15 * a.k, j);
                ctx.stroke();
            }
            ctx.restore();
        }
    for (let e of m.events) {
        let a = map[e.a];
        let b = map[e.b];
        if (e.flight && a && b && wall >= e.at && wall < e.due)
            weapon(ctx, a, b, e, (wall - e.at) / (e.due - e.at));
        if (e.kind === 'impact' && b) {
            let q = (wall - e.at) / 420;
            if (q >= 0 && q < 1) {
                ctx.save();
                ctx.globalAlpha = 1 - q;
                let col = e.shield ? '#82dfff' : '#ffc18a';
                glow(ctx, b.x, b.y, (e.splash ? 8 : 15) * (1 + q), col + '99');
                ctx.strokeStyle = col;
                ctx.lineWidth = 1.3;
                ctx.beginPath();
                ctx.arc(b.x, b.y, 4 + q * (e.splash ? 11 : 20), 0, T);
                ctx.stroke();
                ctx.restore();
            }
        }
    }
    for (let a of positions) {
        if (a.hp <= 0) {
            destruction(ctx, a, (wall - a.dead) / (a.type === 'dread' ? 1750 : 1100), quality);
            continue;
        }
        ship(ctx, a, t, a.id[0] === 'E', quality, region);
        let w = (a.type === 'dread' ? 34 : 24) * (count > 32 ? .76 : 1);
        let x = a.x - w / 2;
        let y = a.y + 20 * a.k + 4;
        ctx.fillStyle = '#091222';
        ctx.fillRect(x, y, w, 6);
        ctx.fillStyle = a.id[0] === 'A' ? '#65e5a8' : '#ff83a0';
        ctx.fillRect(x, y, w * a.hp / a.maxHp, 2.6);
        ctx.fillStyle = '#78caff';
        ctx.fillRect(x, y + 3.5, w * a.shield / a.maxShield, 1.5);
        if (a.weight > 1) {
            ctx.fillStyle = '#dcefff';
            ctx.font = '8px system-ui';
            ctx.textAlign = 'center';
            ctx.fillText('×' + a.weight, a.x, y + 13);
        }
        if (a.shield > 0 && (wall - a.hit < 400 || a.id[0] === 'A' && wall < m.braceUntil)) {
            ctx.strokeStyle = '#8cdaff99';
            ctx.lineWidth = .8;
            ctx.beginPath();
            ctx.ellipse(a.x, a.y, 28 * a.k, 22 * a.k, 0, 0, T);
            ctx.stroke();
            if (quality === 'high') {
                for (let j = 0; j < 6; j++) {
                    let ang = j * T / 6;
                    ctx.beginPath();
                    ctx.arc(a.x + Math.cos(ang) * 15 * a.k, a.y + Math.sin(ang) * 13 * a.k, 7 * a.k, 0, T);
                    ctx.stroke();
                }
            }
        }
        if (a.id === selected) {
            ctx.strokeStyle = '#fff3b0';
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.arc(a.x, a.y, 31 * a.k, 0, T);
            ctx.stroke();
            ctx.setLineDash([]);
        }
    }
    for (let [eventIndex, e] of m.events.entries()) {
        if (e.kind !== 'impact' || damageLabels === 'off' || (damageLabels === 'auto' && count > 15 && (e.splash || eventIndex % 3 !== 0)))
            continue;
        let b = map[e.b];
        let q = (wall - e.at) / 900;
        if (!b || q < .18 || q > 1)
            continue;
        ctx.globalAlpha = 1 - q;
        ctx.font = e.crit ? 'bold 12px system-ui' : '10px system-ui';
        ctx.textAlign = 'center';
        ctx.fillStyle = e.crit ? '#ffe38c' : e.shield ? '#8ad7ff' : '#ffc19e';
        ctx.fillText((e.crit ? 'CRIT ' : '') + fmt(e.amount), b.x, b.y - 16 - q * 20);
        ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (m.boss) {
        ctx.strokeStyle = m.phase === 2 ? '#ff789b99' : '#edc17c88';
        ctx.lineWidth = 2;
        ctx.strokeRect(2, 2, W - 4, H - 4);
        ctx.font = 'bold 12px system-ui';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffd18a';
        ctx.fillText(m.phase === 2 ? 'ARMADA · ENRAGED' : 'BOSS · LEVIATHAN ARMADA', W / 2, 30);
    }
    if (m.result === 'loss') {
        ctx.fillStyle = '#081523ed';
        ctx.fillRect(150, 125, 180, 48);
        ctx.fillStyle = '#ff8da2';
        ctx.font = 'bold 18px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('FLEET RETREAT', W / 2, 154);
    }
    else if (m.result === 'win' && wall >= m.end - VICTORY_MS && wall < m.end) {
        let i = m.i;
        let f = foe(i);
        ctx.fillStyle = '#081523ee';
        ctx.strokeStyle = '#55d9bc99';
        ctx.beginPath();
        ctx.roundRect(63, 105, 354, 98, 9);
        ctx.fill();
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#a5ffe9';
        ctx.font = 'bold 20px system-ui';
        ctx.fillText('✦ VICTORY', 240, 130);
        ctx.font = '10px system-ui';
        ctx.fillStyle = '#a5b9cb';
        ctx.fillText('SECTOR ' + (i + 1) + ' · ' + 'LOOT EARNED', 240, 146);
        [['ORE', f.ore, '#e4f0f8'], ['AETHER', f.aether, '#62ffe4'], ['CREDITS', f.credits, '#ffd18a'], ['XP', 30 + i * 10, '#b8b6ff']].forEach(([label, n, col], j) => {
            let x = 106 + j * 89;
            ctx.fillStyle = col;
            ctx.font = 'bold 15px system-ui';
            ctx.fillText('+' + fmt(n), x, 173, 82);
            ctx.font = '10px system-ui';
            ctx.fillText(label, x, 188);
        });
    }
    $('sceneMode').textContent = (m.result ? 'BATTLE COMPLETE' : m.challenge ? 'CHALLENGE' : 'LIVE COMBAT') + ' · SECTOR ' + (m.i + 1);
    $('battleHud').hidden = false;
    for (let [id, bar, h] of [['hpOwn', 'ownBar', health(m.allies)], ['hpEnemy', 'hostileBar', health(m.enemies)]]) {
        $(id).textContent = Math.round(h * 100) + '%';
        $(bar).style.width = h * 100 + '%';
    }
    if (wall - lastInspect > 250) {
        lastInspect = wall;
        inspect();
    }
}
export function startRenderer() {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce)
        quality = 'calm';
    $('fxQuality').value = quality;
    $('fxQuality').onchange = () => quality = $('fxQuality').value;
    $('damageLabels').onchange = () => damageLabels = $('damageLabels').value;
    $('cameraMode').onclick = () => {
        autoCamera = !autoCamera;
        $('cameraMode').textContent = 'Camera: ' + (autoCamera ? 'Auto' : 'Fixed');
    };
    $('expandCinema').onclick = () => {
        expand(true);
        if (scene.requestFullscreen)
            scene.requestFullscreen().catch(() => {
            });
    };
    $('exitCinema').onclick = () => {
        if (document.fullscreenElement)
            document.exitFullscreen().catch(() => {
            });
        expand(false);
    };
    document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement)
            expand(false);
    });
    function drawShipyardPreviews() {
        for (const c of document.querySelectorAll('[data-ship]')) {
            const context = c.getContext('2d');
            c.width = 336;
            c.height = 264;
            context.setTransform(3, 0, 0, 3, 0, 0);
            const k = { fighter: 1.5, frigate: 1.15, dread: .92 }[c.dataset.ship] || 1;
            ship(context, { type: c.dataset.ship, x: 61, y: 44, k, angle: 0 }, 0);
        }
    }
    drawShipyardPreviews();
    preloadShipSprites().then(drawShipyardPreviews);
    let pointerStart = null;
    cv.addEventListener('pointerdown', e => { pointerStart = { x: e.clientX, y: e.clientY }; });
    cv.addEventListener('pointercancel', () => { pointerStart = null; });
    cv.addEventListener('pointerup', e => {
        if (!pointerStart || Math.hypot(e.clientX - pointerStart.x, e.clientY - pointerStart.y) > 10) { pointerStart = null; return; }
        pointerStart = null;
        let r = cv.getBoundingClientRect();
        let scale = Math.min(r.width / W, r.height / H);
        let x = (e.clientX - r.left - (r.width - W * scale) / 2) / scale;
        let y = (e.clientY - r.top - (r.height - H * scale) / 2) / scale;
        x = (x - view.x) / view.z;
        y = (y - view.y) / view.z;
        let a = positions.filter(u => u.hp > 0).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
        selected = a && Math.hypot(a.x - x, a.y - y) < 30 * a.k + 10 ? a.id : null;
        inspect();
    });
    requestAnimationFrame(frame);
}
