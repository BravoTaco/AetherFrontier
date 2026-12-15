// Canvas rendering, camera, visual quality and ship inspection.
import { s } from '../state.js?v=9.6.1';
import { $, fmt } from '../dom.js?v=9.6.1';
import { health } from '../fleet.js?v=9.6.1';
import { foe, bossName, VICTORY_MS } from '../config.js?v=9.6.1';
import { W, H, T, clamp, mix, rnd } from './math.js?v=9.6.1';
import { glow, line, poly } from './primitives.js?v=9.6.1';
import { expandVisualMission, expandVisualEvents } from './visual-fleet.js?v=9.6.1';
import { position } from './movement.js?v=9.6.1';
import { updateEngines, drawEngineTrails } from './engines.js?v=9.6.1';
import { updateCombatHeadings } from './heading.js?v=9.6.1';
import { ship, preloadShipSprites } from './ships.js?v=9.6.1';
import { weapon, weaponImpact } from './effects.js?v=9.6.1';
import { shieldField, shieldImpact, shieldRecharge, shieldVisualState } from './shields.js?v=9.6.1';
import { destruction, preloadExplosion } from './explosions.js?v=9.6.1';
import { departureWindow, departurePose, transitLabel, drawWarp } from './transit.js?v=9.6.1';
import { background } from './background.js?v=9.6.1';
const cv = $('battlefield');
const ctx = cv.getContext('2d');
cv.width = W * 2;
cv.height = H * 2;
let quality = 'high';
let damageLabels = 'auto';
let autoCamera = true;
let tacticalView = false;
let selected = null;
let positions = [];
let view = { z: 1, x: 0, y: 0 };
let scene = cv.parentElement;
const battleView = scene.parentElement;
let region = -1;
let bg = document.createElement('canvas');
bg.width = W * 2;
bg.height = H * 2;
const bc = bg.getContext('2d');
function expand(on) {
    battleView.classList.toggle('cinema-expanded', on);
    $('exitCinema').hidden = !on;
    document.body.style.overflow = on ? 'hidden' : '';
    if (!on)
        $('inspectFloat').hidden = true;
}
function inspect() {
    let a = positions.find(u => u.id === selected && u.hp > 0 && (u.transit?.alpha ?? 1)>.5);
    let box = $('shipInspect');
    let f = $('inspectFloat');
    box.hidden = !a;
    f.hidden = !a || !battleView.classList.contains('cinema-expanded');
    if (!a)
        return;
    let name = { flagship: 'Flagship', fighter: 'Interceptor', frigate: 'Frigate', dread: 'Dreadnought' }[a.type];
    let hp = Math.round(a.hp / a.maxHp * 100);
    let sh = Math.round(a.shield / a.maxShield * 100);
    const formationLabel = tacticalView ? '1 tactical marker' : '3 visual craft';
    let str = `<strong>${a.id[0] === 'A' ? 'ALLIED' : 'HOSTILE'} · ${name}${a.weight > 1 ? ' ×' + a.weight : ''}</strong>${a.type==='flagship'?'':'<div><small>Formation stats · ' + formationLabel + '</small></div>'}<div><small>${fmt(a.p)} power · ${a.type === 'frigate' ? (a.advancing ? 'Advancing · ' : 'Medium-range strafing · ') : ''}${{ flagship: 'Railgun', fighter: 'Pulse lasers', frigate: 'Plasma / missiles', dread: 'Ion / reactor beam' }[a.type]}</small></div><small>Hull ${hp}%</small><div class="health"><i style="width:${hp}%"></i></div><small>Shield ${sh}%</small><div class="health"><i style="width:${sh}%;background:#72c8ff"></i></div><div class="stats"><div><small>Damage dealt</small><br>${fmt(a.dealt || 0)}</div><div><small>Ships disabled</small><br>${fmt(a.destroyed || 0)}</div></div>`;
    box.innerHTML = str + '<small>Tap empty space to close.</small>';
    f.innerHTML = str;
}
let prev = 0;
let missionStart = -1;
let lastInspect = 0;
// Renderer-only heading history; never included in saved combat state.
const combatHeadings = new Map();
const engineHistory = new Map();
let headingFrame = null;
function tacticalPositions(m) {
    return [m.allies, m.enemies].flatMap((units, side) => {
        const types = ['flagship', 'dread', 'frigate', 'fighter'];
        return types.flatMap((type, lane) => {
            const formations = units.filter(u => u.type === type);
            const rows = Math.ceil(formations.length / (formations.length > 9 ? 2 : 1));
            return formations.map((u, i) => {
                const x = [22, 58, 100, 158][lane] + (i >= rows ? 25 : 0);
                return { ...u, x: side ? W - x : x, y: 46 + (i % rows + .5) * 222 / rows,
                    k: .58, angle: side ? Math.PI : 0 };
            });
        });
    });
}
function drawTactical(m, map, wall, t) {
    ctx.fillStyle = '#050c17a8';
    ctx.fillRect(0, 0, W, H);
    let shots = 0;
    for (const e of m.events) {
        const a = map[e.a], b = map[e.b];
        if (!e.flight || !a || !b || wall < e.at || wall >= e.due || shots >= 10) continue;
        const f = (wall - e.at) / (e.due - e.at);
        ctx.globalAlpha = .55;
        line(ctx, mix(a.x, b.x, Math.max(0, f - .12)), mix(a.y, b.y, Math.max(0, f - .12)),
            mix(a.x, b.x, f), mix(a.y, b.y, f), a.id[0] === 'A' ? '#62e1c7' : '#ff819f', 1);
        ctx.globalAlpha = 1;
        shots++;
    }
    for (const a of positions) {
        if (a.hp <= 0) continue;
        const allied = a.id[0] === 'A';
        const x = a.x - 12, y = a.y - 9;
        ctx.fillStyle = '#101e2deb';
        ctx.fillRect(x, y, 24, 19);
        ctx.strokeStyle = a.id === selected ? '#fff3b0' : allied ? '#459a89' : '#ac5874';
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, 24, 19);
        ship(ctx, { ...a, x: a.x - 3, y: a.y - 3, k: .19 }, t, !allied, 'calm', region);
        ctx.fillStyle = '#f2f7ff';
        ctx.font = 'bold 8px system-ui';
        ctx.textAlign = 'right';
        ctx.fillText(a.weight, x + 22, y + 8, 12);
        ctx.fillStyle = allied ? '#65e5a8' : '#ff83a0';
        ctx.fillRect(x + 2, y + 11, 20 * a.hp / a.maxHp, 2.5);
        ctx.fillStyle = '#78e7f4';
        ctx.fillRect(x + 2, y + 15, 20 * a.shield / a.maxShield, 2);
    }
}
function frame(ms) {
    requestAnimationFrame(frame);
    if (ms - prev < (quality === 'high' ? 30 : 45))
        return;
    prev = ms;
    if ($("combat").hidden && !battleView.classList.contains("cinema-expanded")) return;
    let wall = Date.now();
    let m = s.mission;
    if (!m)
        return;
    if (m.start !== missionStart) {
        missionStart = m.start;
        selected = null;
        combatHeadings.clear();
        engineHistory.clear();
        headingFrame = null;
    }
    region = background(m.i, bc, ms, tacticalView ? 'calm' : quality);
    let age = (wall - m.start) / 1000;
    let t = age;
    const departure = departureWindow(m, wall);
    const poseAge = departure ? Math.min(age,(departure.start-m.start)/1000) : age;
    const visualMission = tacticalView ? m : expandVisualMission(m);
    positions = tacticalView ? tacticalPositions(m) : [...visualMission.allies, ...visualMission.enemies].map(u => position(u, visualMission, u.hp<=0?age:poseAge, quality));
    let map = Object.fromEntries(positions.map(u => [u.id, u]));
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.drawImage(bg, 0, 0, W, H);
    if (tacticalView) {
        view = { z: 1, x: 0, y: 0 };
        drawTactical(m, map, wall, t);
    } else {
        const extraEvents=expandVisualEvents(m.events,map);
        const visualShots=[...extraEvents.primaryFlights,...extraEvents.flights];
        const turnDt = headingFrame === null ? 0 : Math.min(.1, Math.max(0, (ms - headingFrame) / 1000));
        const engineDt = headingFrame === null ? 0 : Math.max(0, (ms-headingFrame)/1000);
        headingFrame = ms;
        updateCombatHeadings(positions, map, visualShots, combatHeadings, departure ? 0 : turnDt);
        if(departure) {
            positions = positions.map(u=>departurePose(u,departure,quality));
            map = Object.fromEntries(positions.map(u=>[u.id,u]));
        }
        updateEngines(positions,engineHistory,ms/1000,engineDt,quality,region);
        let count = positions.length;
        let desired = autoCamera && quality !== 'calm' ? (count < 5 ? 1.03 : count < 12 ? .99 : count < 32 ? .95 : .92) : 1;
        let focus = W / 2; // Keep both warp lanes framed; do not chase departing ships.
        let shake = !departure && quality === 'high' && autoCamera ? extraEvents.primaryFlights.some(e => wall >= e.at && wall - e.at < 200 && (map[e.a]?.type === 'dread' || e.kind === 'barrage')) ? 1.6 : 0 : 0;
        view.z = mix(view.z, desired, .065);
        view.x = mix(view.x, W / 2 - focus * view.z, .08);
        view.y = mix(view.y, H / 2 - H / 2 * view.z, .08);
        if (!autoCamera) {
            view = { z: 1, x: 0, y: 0 };
        }
        ctx.save();
        ctx.translate(view.x + Math.sin(ms * .1) * shake, view.y + Math.cos(ms * .12) * shake);
        ctx.scale(view.z, view.z);
        const secondaryQuality=quality==='high'?'low':'calm';
        drawEngineTrails(ctx,positions.filter(u=>!u.transit && (!u.visualSlot || quality==='high')),ms/1000,quality,region);
        for(const a of positions) drawWarp(ctx,a,a.visualSlot?secondaryQuality:quality,region);
        for (let e of visualShots) {
            let a = map[e.a];
            let b = map[e.b];
            if (e.flight && a && b && wall >= e.at && wall < e.due)
                weapon(ctx, a, b, e, (wall - e.at) / (e.due - e.at), e.visualOnly?secondaryQuality:quality, region);
        }
        for (let a of positions) {
            if (a.hp <= 0) {
                if (a.dead) destruction(ctx, a, wall - a.dead, a.visualSlot?secondaryQuality:quality, region);
                continue;
            }
            const opacity = a.transit?.alpha ?? 1;
            if(opacity < .015) continue;
            ctx.save();
            ctx.globalAlpha=opacity;
            ship(ctx, a, t, a.id[0] === 'E', a.visualSlot?secondaryQuality:quality, region);
            if(a.transit && (a.transit.phase==='departure' || a.transit.deploy<.7)) {ctx.restore();continue;}
            // One readable health display per formation; replicas share these stats.
            if(a.visualSlot && a.id!==selected) {ctx.restore();continue;}
            let w = Math.min(a.type === 'dread' ? 34 : 24, Math.max(11,40*a.k)) * (count > 32 ? .86 : 1);
            let x = a.x - w / 2;
            let y = a.y + 20 * a.k + 4;
            ctx.fillStyle = '#091222';
            ctx.fillRect(x, y, w, 6);
            ctx.fillStyle = a.id[0] === 'A' ? '#65e5a8' : '#ff83a0';
            ctx.fillRect(x, y, w * a.hp / a.maxHp, 2.6);
            const shieldFraction = shieldVisualState(a.visualSlot?{...a,id:a.formationId}:a, m.events, wall);
            ctx.fillStyle = a.shield/a.maxShield < .25 ? '#ffd18a' : '#78e7f4';
            ctx.fillRect(x, y + 3.5, w * shieldFraction, 1.5);
            if (a.weight > 1) {
                ctx.fillStyle = '#dcefff';
                ctx.font = '8px system-ui';
                ctx.textAlign = 'center';
                ctx.fillText('×' + a.weight, a.x, y + 13);
            }
            shieldField(ctx, a, wall, a.id[0] === 'A' && wall < m.braceUntil, quality, region);
            if (a.id === selected) {
                ctx.strokeStyle = '#fff3b0';
                ctx.setLineDash([3, 3]);
                ctx.beginPath();
                ctx.arc(a.x, a.y, 31 * a.k, 0, T);
                ctx.stroke();
                ctx.setLineDash([]);
            }
            ctx.restore();
        }
        for (const e of [...m.events,...extraEvents.impacts]) {
            const b = map[e.b];
            if (!b || b.transit?.phase==='departure') continue;
            const impactQuality=e.visualOnly?secondaryQuality:quality;
            if (e.kind === 'shieldRestore') shieldRecharge(ctx, b, e, wall - e.at, impactQuality, region);
            if (e.kind === 'impact') {
                if (e.shield) shieldImpact(ctx, b, e, wall - e.at, impactQuality, region, map[e.shieldSource || e.a], map[e.breakSource]);
                // Mixed impacts can penetrate the shield. Render hull sparks only for actual hull damage.
                if (b.hp > 0 && (e.hullDamage > 0 || !e.shield))
                    weaponImpact(ctx, b, { ...e, shield: false }, wall - e.at, impactQuality, map[e.a]);
            }
        }
        for (let [eventIndex, e] of m.events.entries()) {
            if (e.kind !== 'impact' || damageLabels === 'off' || (damageLabels === 'auto' && count > 15 && (e.splash || eventIndex % 3 !== 0)))
                continue;
            let b = map[e.b];
            let q = (wall - e.at) / 900;
            if (!b || b.transit?.phase==='departure' || q < .18 || q > 1)
                continue;
            ctx.globalAlpha = 1 - q;
            ctx.font = e.crit ? 'bold 12px system-ui' : '10px system-ui';
            ctx.textAlign = 'center';
            ctx.fillStyle = e.crit ? '#ffe38c' : e.shield ? '#8ad7ff' : '#ffc19e';
            ctx.fillText((e.crit ? 'CRIT ' : '') + fmt(e.amount), b.x, b.y - 16 - q * 20);
            ctx.globalAlpha = 1;
        }
        ctx.restore();
    }
    if (m.boss) {
        ctx.strokeStyle = m.phase === 2 ? '#ff789b99' : '#edc17c88';
        ctx.lineWidth = 2;
        ctx.strokeRect(2, 2, W - 4, H - 4);
        ctx.font = 'bold 12px system-ui';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffd18a';
        ctx.fillText(bossName(m.i).toUpperCase() + (m.phase === 2 ? ' · ENRAGED' : ''), W / 2, 30);
    }
    if (m.result === 'loss') {
        ctx.fillStyle = '#081523ed';
        ctx.fillRect(150, 39, 180, 28);
        ctx.fillStyle = '#ff8da2';
        ctx.font = 'bold 18px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('FLEET RETREAT', W / 2, 59);
    }
    else if (m.result === 'win' && wall >= m.end - VICTORY_MS && wall < m.end && !positions.some(u => u.hp <= 0 && u.dead && wall - u.dead < 300)) {
        let i = m.i;
        let f = foe(i);
        ctx.fillStyle = '#081523ee';
        ctx.strokeStyle = '#55d9bc99';
        ctx.beginPath();
        ctx.roundRect(63, 39, 354, 51, 6);
        ctx.fill();
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#a5ffe9';
        ctx.font = 'bold 13px system-ui';
        ctx.fillText('✦ VICTORY · SECTOR ' + (i+1), 240, 54);
        [['ORE', f.ore, '#e4f0f8'], ['AETHER', f.aether, '#62ffe4'], ['CREDITS', f.credits, '#ffd18a'], ['XP', 30 + i * 10, '#b8b6ff']].forEach(([label, n, col], j) => {
            let x = 106 + j * 89;
            ctx.fillStyle = col;
            ctx.font = 'bold 12px system-ui';
            ctx.fillText('+' + fmt(n), x, 70, 82);
            ctx.font = '8px system-ui';
            ctx.fillText(label, x, 83);
        });
    }
    $('sceneMode').textContent = transitLabel(m,wall) + ' · SECTOR ' + (m.i + 1) + (tacticalView ? ' · TACTICAL' : '');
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
    $('tacticalToggle').onclick = () => {
        tacticalView = !tacticalView;
        $('tacticalToggle').setAttribute('aria-pressed', String(tacticalView));
        $('tacticalToggle').textContent = tacticalView ? 'Cinematic view' : 'Tactical view';
        selected = null;
        combatHeadings.clear();
        engineHistory.clear();
        headingFrame = null;
        inspect();
    };
    $('cameraMode').onclick = () => {
        autoCamera = !autoCamera;
        $('cameraMode').textContent = 'Camera: ' + (autoCamera ? 'Auto' : 'Fixed');
    };
    $('expandCinema').onclick = () => {
        expand(true);
        if (battleView.requestFullscreen)
            battleView.requestFullscreen().catch(() => {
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
        let a = positions.filter(u => u.hp > 0 && (u.transit?.alpha ?? 1)>.5).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
        selected = a && Math.hypot(a.x - x, a.y - y) < 30 * a.k + 10 ? a.id : null;
        inspect();
    });
    requestAnimationFrame(frame);
}
