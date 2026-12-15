// Canvas rendering, camera, visual quality and ship inspection.
import { s } from '../state.js?v=9.5.3';
import { $, fmt } from '../dom.js?v=9.5.3';
import { health } from '../fleet.js?v=9.5.3';
import { foe, VICTORY_MS } from '../config.js?v=9.5.3';
import { W, H, T, clamp, mix, rnd } from './math.js?v=9.5.3';
import { glow, line, poly } from './primitives.js?v=9.5.3';
import { position } from './movement.js?v=9.5.3';
import { updateCombatHeadings } from './heading.js?v=9.5.3';
import { ship, preloadShipSprites } from './ships.js?v=9.5.3';
import { weapon } from './effects.js?v=9.5.3';
import { destruction, preloadExplosion } from './explosions.js?v=9.5.3';
import { background, stars } from './background.js?v=9.5.3';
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
// Renderer-only heading history; never included in saved combat state.
const combatHeadings = new Map();
let headingFrame = null;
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
        combatHeadings.clear();
        headingFrame = null;
    }
    region = background(m.i, region, bc);
    let age = (wall - m.start) / 1000;
    let t = age;
    positions = [...m.allies, ...m.enemies].map(u => position(u, m, t, quality));
    let map = Object.fromEntries(positions.map(u => [u.id, u]));
    const turnDt = headingFrame === null ? 0 : Math.min(.1, Math.max(0, (ms - headingFrame) / 1000));
    headingFrame = ms;
    updateCombatHeadings(positions, map, m.events, combatHeadings, turnDt);
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.drawImage(bg, 0, 0, W, H);
    for (let [x, y, a] of stars) {
        ctx.globalAlpha = .12 + a * .28;
        ctx.fillStyle = '#e0efff';
        let X = (x - (ms / 1000 * (.4 + a * 2)) % W + W) % W;
        ctx.fillRect(X, y, .35 + a * .6, .35 + a * .6);
        if (age < .8 && quality !== 'calm')
            line(ctx, X, y, X + 22 * (1 - age / .8), y, '#bceaff66', .7);
    }
    ctx.globalAlpha = 1;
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
                if (!e.shield) {
                    for (let j = 0; j < 5; j++) {
                        const angle = rnd(j + e.at) * T;
                        const r = q * (8 + rnd(j + 30) * 15);
                        const x = b.x + Math.cos(angle) * r, y = b.y + Math.sin(angle) * r;
                        line(ctx, x, y, x + Math.cos(angle)*4, y + Math.sin(angle)*4, '#ffcf8a', .8);
                    }
                }
                ctx.restore();
            }
        }
    }
    for (let a of positions) {
        if (a.hp <= 0) {
            if (a.dead) destruction(ctx, a, wall - a.dead, quality, region);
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
            ctx.save();
            const flash = wall < m.braceUntil && a.id[0] === 'A' ? .50 : Math.max(0,1-(wall-a.hit)/400);
            const rx = ({fighter:25,flagship:35,frigate:38,dread:48}[a.type])*a.k;
            const ry = ({fighter:23,flagship:26,frigate:23,dread:28}[a.type])*a.k;
            ctx.translate(a.x,a.y); ctx.rotate(a.angle); ctx.scale(rx,ry);
            const field = ctx.createRadialGradient(0,0,0,0,0,1);
            field.addColorStop(0,'transparent'); field.addColorStop(.65,'transparent'); field.addColorStop(.90,'#4babff22'); field.addColorStop(.98,'#a8edffcc'); field.addColorStop(1,'transparent');
            ctx.globalAlpha = flash*.65; ctx.fillStyle=field; ctx.beginPath(); ctx.arc(0,0,1,0,T); ctx.fill(); ctx.restore();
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
    else if (m.result === 'win' && wall >= m.end - VICTORY_MS && wall < m.end && !positions.some(u => u.hp <= 0 && u.dead && wall - u.dead < 300)) {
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
    preloadExplosion();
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
