import { battleSpoils } from '../exploration.js';
import { displayTime } from '../timeline.js?v=9.6.1-galaxy';
// Canvas rendering, camera, visual quality and ship inspection.
import { s } from '../state.js?v=9.6.1';
import { $, fmt } from '../dom.js?v=9.6.1';
import { health } from '../fleet.js?v=9.6.1-galaxy';
import { foe, bossName, VICTORY_MS } from '../config.js?v=9.6.1';
import { W, H, T, mix } from './math.js?v=9.6.1';
import { expandVisualMission, expandVisualEvents } from './visual-fleet.js?v=9.6.1';
import { position } from './movement.js?v=9.6.1';
import { updateEngines, drawEngineTrails } from './engines.js?v=9.6.1';
import { updateCombatHeadings } from './heading.js?v=9.6.1';
import { ship, preloadShipSprites } from './ships.js?v=9.6.1';
import { weapon, weaponImpact } from './effects.js?v=9.6.1';
import { shieldField, shieldImpact, shieldRecharge, shieldVisualState } from './shields.js?v=9.6.1';
import { destruction, preloadExplosion } from './explosions.js?v=9.6.1';
import { departureWindow, departurePose, transitLabel, drawWarp } from './transit.js?v=9.6.1';
import { background, REGION_NAMES, regionForSector } from './background.js?v=9.6.1';
import { renderTacticalBoard, bindTacticalBoard } from './tactical-ui.js?v=9.6.1-cinema';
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
function positionCommandBar() {
    const commands = $('battleCommands');
    const dock = tacticalView && !battleView.classList.contains('cinema-expanded') ? $('tacticalCommands') : battleView;
    if (commands.parentElement !== dock)
        dock.append(commands);
    $('tacticalCommands').hidden = dock === battleView;
}
function expand(on) {
    battleView.classList.toggle('cinema-expanded', on);
    $('exitCinema').hidden = !on;
    document.body.style.overflow = on ? 'hidden' : '';
    positionCommandBar();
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
    let str = `<strong>${a.id[0] === 'A' ? 'ALLIED' : 'HOSTILE'} · ${name}${a.weight > 1 ? ' ×' + a.weight : ''}</strong>${a.type==='flagship'?'':'<div><small>Formation stats · 3 visual craft</small></div>'}<div><small>${fmt(a.p)} power · ${a.type === 'frigate' ? (a.advancing ? 'Advancing · ' : 'Medium-range strafing · ') : ''}${{ flagship: 'Railgun', fighter: 'Pulse lasers', frigate: 'Plasma / missiles', dread: 'Ion / reactor beam' }[a.type]}</small></div><small>Hull ${hp}%</small><div class="health"><i style="width:${hp}%"></i></div><small>Shield ${sh}%</small><div class="health"><i style="width:${sh}%;background:#72c8ff"></i></div><div class="stats"><div><small>Damage dealt</small><br>${fmt(a.dealt || 0)}</div><div><small>Ships disabled</small><br>${fmt(a.destroyed || 0)}</div></div>`;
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
function updateBattleHud(m, wall) {
    const label = tacticalView && m.result ? (m.result === 'win' ? 'VICTORY' : 'FLEET RETREAT') : transitLabel(m, wall);
    $('sceneMode').textContent = label + ' · SECTOR ' + (m.i + 1) +
        (tacticalView && m.boss ? ' · BOSS PHASE ' + m.phase : '');
    $('battleHud').hidden = false;
    for (const [id, bar, h] of [['hpOwn', 'ownBar', health(m.allies)], ['hpEnemy', 'hostileBar', health(m.enemies)]]) {
        $(id).textContent = Math.round(h * 100) + '%';
        $(bar).style.width = h * 100 + '%';
    }
}
function frame(ms) {
    requestAnimationFrame(frame);
    if (ms - prev < (tacticalView ? 80 : quality === 'high' ? 30 : 45))
        return;
    prev = ms;
    if ($("combat").hidden && !battleView.classList.contains("cinema-expanded")) return;
    let wall = displayTime();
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
    if (tacticalView) {
        const environment = 'ENVIRONMENT · ' + REGION_NAMES[regionForSector(m.i)];
        if ($('environmentName').textContent !== environment)
            $('environmentName').textContent = environment;
        renderTacticalBoard(m, wall);
        updateBattleHud(m, wall);
        return;
    }
    const finale = m.boss && m.result === 'win' && m.resolvedAt && quality !== 'calm' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const elapsed = wall - m.resolvedAt;
    // Stretch the impact, then catch up before the next deployment.
    if (finale && elapsed >= 0 && elapsed < 1200)
        wall = m.resolvedAt + (elapsed < 600 ? elapsed * .4 : 240 + (elapsed - 600) * 1.6);
    region = background(m.i, bc, ms, quality);
    let age = (wall - m.start) / 1000;
    let t = age;
    const departure = departureWindow(m, wall);
    const poseAge = departure ? Math.min(age,(departure.start-m.start)/1000) : age;
    const visualMission = expandVisualMission(m);
    positions = [...visualMission.allies, ...visualMission.enemies].map(u => position(u, visualMission, u.hp<=0?age:poseAge, quality));
    let map = Object.fromEntries(positions.map(u => [u.id, u]));
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.drawImage(bg, 0, 0, W, H);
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
        if (a.id.startsWith('E') && m.bossMove?.resolved && wall<m.bossMove.endsAt) {
            if (m.i===14 && wall>=m.boostUntil) ctx.globalAlpha *= .16;
            if (m.i===19 && s.stance!=='heavy' && !a.visualSlot) {
                ctx.save();
                ctx.globalAlpha *= .42;
                ctx.translate(12,-10);
                ship(ctx,a,t,true,'calm',region);
                ctx.restore();
            }
        }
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
        if (e.kind === 'arc' && map[e.a]) drawStormArc(ctx, map[e.a], b, wall - e.at);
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
    if (finale && elapsed >= 0 && elapsed < 1250) {
        const last = m.enemies.find(u => u.dead === m.resolvedAt);
        if (last && map[last.id]) victoryBurst(ctx, map[last.id], elapsed);
    }
    ctx.restore();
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
        let f = battleSpoils(i,m.gear,m.expedition,m.patrol);
        ctx.save();
        if (finale) {
            const reveal = Math.min(1, (wall - (m.end - VICTORY_MS)) / 320);
            ctx.translate(0, -12 * (1 - reveal) ** 2);
            ctx.globalAlpha = .45 + .55 * reveal;
        }
        ctx.fillStyle = '#081523ee';
        ctx.strokeStyle = m.boss ? '#ffcf7b' : '#55d9bc99';
        ctx.beginPath();
        ctx.roundRect(63, 39, 354, 51, 6);
        ctx.fill();
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.font = 'bold 13px system-ui';
        ctx.fillStyle = m.boss ? '#ffdc89' : '#a5ffe9';
        ctx.fillText((m.boss ? '✦ BOSS DEFEATED' : '✦ VICTORY') + ' · SECTOR ' + (i+1), 240, 54);
        [['ORE', f.ore, '#e4f0f8'], ['AETHER', f.aether, '#62ffe4'], ['CREDITS', f.credits, '#ffd18a'], ['XP', 30 + i * 10, '#b8b6ff']].forEach(([label, n, col], j) => {
            let x = 106 + j * 89;
            ctx.fillStyle = col;
            ctx.font = 'bold 12px system-ui';
            ctx.fillText('+' + fmt(n), x, 70, 82);
            ctx.font = '8px system-ui';
            ctx.fillText(label, x, 83);
        });
        ctx.restore();
    }
    updateBattleHud(m, wall);
    if (wall - lastInspect > 250) {
        lastInspect = wall;
        inspect();
    }
}
export function startRenderer() {
    preloadExplosion();
    bindTacticalBoard();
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
        scene.classList.toggle('is-tactical', tacticalView);
        cv.hidden = tacticalView;
        $('tacticalBoard').hidden = !tacticalView;
        positionCommandBar();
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

function drawStormArc(ctx, a, b, age) {
    if (age < 0 || age > 520) return;
    ctx.save();
    ctx.globalAlpha = 1 - age / 520;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const amplitude = Math.min(10, Math.hypot(b.y - a.y, b.x - a.x) / 6);
    for (let i = 1; i < 12; i++) {
        const offset = amplitude * Math.sin(i * 17 + Math.floor(age / 80) * 3);
        ctx.lineTo(a.x + (b.x - a.x) * i / 12 - offset * Math.sin(angle),
            a.y + (b.y - a.y) * i / 12 + offset * Math.cos(angle));
    }
    ctx.lineTo(b.x, b.y);
    ctx.shadowColor = '#9966ff';
    ctx.shadowBlur = 10;
    ctx.strokeStyle = '#aa79ff';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = '#f1ffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
}

function victoryBurst(ctx, ship, elapsed) {
    ctx.save();
    ctx.translate(ship.x,ship.y);
    ctx.globalCompositeOperation = 'lighter';
    for (let wave=0;wave<3;wave++) {
        const t=(elapsed-wave*145)/950;
        if (t<0 || t>1) continue;
        ctx.globalAlpha=(1-t)**2;
        ctx.strokeStyle=['#ffbd73','#ff7855','#fff2be'][wave];
        ctx.lineWidth=4*(1-t);
        ctx.beginPath();
        ctx.arc(0,0,6+150*Math.sqrt(t),0,Math.PI*2);
        ctx.stroke();
        for (let n=0;n<22;n++) {
            const angle=n*2.4+wave;
            const radius=(32+(n*43)%109)*(1-(1-t)**3);
            const x=Math.cos(angle)*radius,y=Math.sin(angle)*radius;
            ctx.beginPath();
            ctx.moveTo(x*.91,y*.91);
            ctx.lineTo(x,y);
            ctx.stroke();
        }
    }
    ctx.restore();
}
