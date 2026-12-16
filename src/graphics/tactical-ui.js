import { displayTime } from '../timeline.js';
// A tactical marker maps to one combat formation, including its real ship count.
import { $, fmt } from '../dom.js?v=9.6.1';

const tacticalClasses = {
    flagship: ['Flagship', 'FL'],
    fighter: ['Interceptor', 'IN'],
    frigate: ['Frigate', 'FR'],
    dread: ['Dreadnought', 'DN']
};

let boardMission = null;
let tacticalSelected = null;
const markers = new Map();

function formationName(unit) {
    return (unit.id.startsWith('A') ? 'Allied ' : 'Hostile ') + tacticalClasses[unit.type][0];
}

function refreshTacticalDetail(m, wall) {
    const marker = markers.get(tacticalSelected);
    $('tacticalDetail').hidden = !marker;
    $('tacticalHint').hidden = !!marker;
    if (!marker) return;
    const unit = marker.unit;
    $('tacticalContact').textContent = formationName(unit) + ' · ' +
        (unit.weight === 1 ? '1 ship' : fmt(unit.weight) + ' ships') + (unit.hp <= 0 ? ' · Disabled' : '');
    $('tacticalHull').textContent = marker.hull.dataset.percent + '%';
    $('tacticalShields').textContent = marker.shield.dataset.percent + '%';
    $('tacticalPower').textContent = fmt(unit.p);
    $('tacticalDamage').textContent = fmt(unit.dealt || 0);
    const shot = unit.hp > 0 && m.events.findLast(e => e.flight && e.a === unit.id && e.at <= wall && wall - e.at <= 1800);
    const target = shot && markers.get(shot.b);
    $('tacticalEngaging').hidden = !target;
    if (target) $('tacticalEngaging').textContent = 'Latest target · ' + formationName(target.unit);
}

function selectTacticalFormation(id) {
    markers.get(tacticalSelected)?.button.setAttribute('aria-pressed', 'false');
    tacticalSelected = id;
    markers.get(id)?.button.setAttribute('aria-pressed', 'true');
    refreshTacticalDetail(boardMission, displayTime());
}

function createTacticalSide(units, id) {
    const group = document.createDocumentFragment();
    const typeCounts = {};
    for (const unit of units) {
        const [, code] = tacticalClasses[unit.type];
        typeCounts[unit.type] = (typeCounts[unit.type] || 0) + 1;
        const button = document.createElement('button');
        const description = formationName(unit) + ' ' + typeCounts[unit.type] + ', ' +
            unit.weight + (unit.weight === 1 ? ' ship' : ' ships');
        button.type = 'button';
        button.className = 'formation-marker';
        button.setAttribute('aria-label', description);
        button.title = description;
        button.setAttribute('aria-pressed', 'false');
        button.innerHTML = `<span class="formation-class" aria-hidden="true">${code}</span><b aria-hidden="true">${fmt(unit.weight)}</b>
            <span class="formation-meter hull" aria-hidden="true"><i></i></span>
            <span class="formation-meter shield" aria-hidden="true"><i></i></span>`;
        const hull = button.querySelector('.hull i');
        const shield = button.querySelector('.shield i');
        button.onclick = () => selectTacticalFormation(tacticalSelected === unit.id ? null : unit.id);
        markers.set(unit.id, { button, hull, shield, unit });
        group.append(button);
    }
    $(id).replaceChildren(group);
}

function updateFormationMeter(bar, fraction) {
    const percent = Math.round(fraction * 100);
    if (bar.dataset.percent === String(percent)) return;
    bar.dataset.percent = percent;
    bar.style.width = percent + '%';
}

export function renderTacticalBoard(m, wall) {
    if (boardMission !== m || markers.size !== m.allies.length + m.enemies.length) {
        boardMission = m;
        tacticalSelected = null;
        markers.clear();
        createTacticalSide(m.allies, 'tacticalAllied');
        createTacticalSide(m.enemies, 'tacticalHostile');
    }
    const hits = new Set(m.events.filter(e => e.kind === 'impact' && !e.splash && wall - e.at < 260).map(e => e.b));
    let allied = 0;
    let hostile = 0;
    for (const { button, hull, shield, unit } of markers.values()) {
        const living = unit.hp > 0;
        if (living) {
            if (unit.id.startsWith('A')) allied++;
            else hostile++;
        }
        button.classList.toggle('formation-hit', living && hits.has(unit.id));
        button.classList.toggle('formation-disabled', !living);
        updateFormationMeter(hull, unit.hp / unit.maxHp);
        updateFormationMeter(shield, unit.shield / unit.maxShield);
    }
    $('tacticalAlliedCount').textContent = allied + '/' + m.allies.length;
    $('tacticalHostileCount').textContent = hostile + '/' + m.enemies.length;
    refreshTacticalDetail(m, wall);
}

export function bindTacticalBoard() {
    $('tacticalClose').onclick = () => {
        const previous = markers.get(tacticalSelected);
        selectTacticalFormation(null);
        previous?.button.focus();
    };
}
