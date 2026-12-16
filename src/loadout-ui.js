import { s, clock } from './state.js?v=9.6.1';
import { $ } from './dom.js?v=9.6.1';
import { cores, doctrines, coreStrength } from './loadout.js';

export function bindLoadout(act) {
    $('doctrines').innerHTML = Object.entries(doctrines).map(([id, [name, effect]]) =>
        '<button data-doctrine="' + id + '"><b>' + name + '</b><small>' + effect + '</small></button>').join('');
    $('coreList').innerHTML = Object.entries(cores).map(([id, [name, rarity]]) =>
        '<button data-core="' + id + '" class="tier-' + rarity + '"><span>' + rarity + '</span><b>' + name + '</b><small></small></button>').join('');
    for (const button of document.querySelectorAll('[data-doctrine],[data-core]')) {
        button.onclick = () => act(() => {
            if (button.dataset.core) s.core = button.dataset.core;
            else s.doctrine = button.dataset.doctrine;
        });
    }
    $('openBuild').onclick = () => {
        document.querySelector('[data-tab="fleet"]').click();
        $('loadout').open = true;
        $('loadout').scrollIntoView({block:'center'});
    };
}

function buildName(build) {
    return [doctrines[build?.doctrine]?.[0], cores[build?.core]?.[0]].filter(Boolean).join(' + ') || 'Choose a specialization';
}

export function renderLoadout() {
    const m = s.mission;
    const active = m.build;
    const pending = (active?.core ?? null) !== s.core || (active?.doctrine ?? null) !== s.doctrine ||
        (active?.rank || 0) !== (s.cores[s.core] || 0);
    $('buildName').textContent = buildName(s) + (pending ? ' · Next battle' : '');
    $('activeBuild').textContent = m.pulse && clock.last - m.pulse.at < 1500 ? m.pulse.text :
        'Loadout · ' + buildName(active) + (pending ? ' · Change queued' : '');
    const drop = s.discovery;
    $('latestCore').textContent = drop ? 'S' + drop.sector + ' loot · ' + cores[drop.key][1] + ' ' +
        cores[drop.key][0] + ' · Rank ' + drop.rank + (drop.key === s.core ? ' · Equipped' : ' · Inspect ›') :
        'Win a battle to recover your first core ›';
    $('latestCore').className = drop ? 'tier-' + cores[drop.key][1] : '';
    const cue = $('buildCue');
    const recent = drop && clock.last >= drop.at && clock.last - drop.at < 2800;
    const message = recent ? (drop.rank === 1 ? 'Recovered ' : 'Upgraded ') + cores[drop.key][0] + ' · Rank ' + drop.rank :
        m.pulse && clock.last - m.pulse.at < 1400 ? m.pulse.text :
        m.result === 'win' && m.boss ? 'Boss defeated · Sector ' + (m.i + 1) : '';
    if (cue.textContent !== message) {
        cue.hidden = !message;
        cue.textContent = message;
        cue.className = recent ? 'tier-' + cores[drop.key][1] : '';
    }
    if (!$('loadout').open) return;
    for (const button of $('doctrines').children)
        button.setAttribute('aria-pressed', String(button.dataset.doctrine === s.doctrine));
    for (const button of $('coreList').children) {
        const id = button.dataset.core;
        const rank = s.cores[id] || 0;
        button.disabled = !rank;
        button.setAttribute('aria-pressed', String(id === s.core));
        button.querySelector('small').textContent = (rank ? 'Rank ' + rank + '/3' : 'Locked') +
            ' · ' + cores[id][3](coreStrength(rank || 1));
    }
}
