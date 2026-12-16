import { s, clock } from './state.js?v=9.6.1';
import { $ } from './dom.js?v=9.6.1';
import { liveRate } from './timeline.js?v=9.6.1-galaxy';
import { cores, coreStrength } from './loadout.js?v=9.6.1-galaxy';
import { unlockAudio, updateVolume, sound } from './audio.js';

export function bindPresentation(act) {
    for (const event of ['pointerdown','keydown'])
        document.addEventListener(event, unlockAudio, { passive:true });
    for (const button of $('rates').children)
        button.onclick = () => act(() => { s.speed = Number(button.value); });
    $('bossRate').onchange = () => {
        const checked = $('bossRate').checked;
        act(() => { s.normalBoss = checked; });
    };
    $('muteFx').onclick = () => act(() => {
        s.muted = !s.muted;
        updateVolume();
        sound('buy');
    });
    $('fxVolume').oninput = () => {
        s.volume = Number($('fxVolume').value);
        updateVolume();
    };
    $('fxVolume').onchange = () => act(() => sound('buy'));
    $('equipDrop').onclick = () => {
        const key = s.discovery?.key;
        act(() => {
            if (!s.cores[key]) return;
            s.core = key;
            sound('buy');
        });
    };
}

let shownDrop, comparedCore, comparedMission;
export function renderPresentation() {
    for (const button of $('rates').children)
        button.setAttribute('aria-pressed', String(Number(button.value) === (s.speed || 1)));
    const rate = liveRate(s.mission, true);
    $('rateNote').textContent = rate !== (s.speed || 1) ? 'Boss · 1×' : 'Auto · ' + rate + '×';
    $('bossRate').checked = s.normalBoss !== false;
    $('fxVolume').value = s.volume ?? 35;
    $('muteFx').textContent = s.muted ? 'Unmute' : 'Mute';
    $('muteFx').setAttribute('aria-pressed',String(!!s.muted));
    updateVolume();
    const drop = s.discovery;
    $('dropCard').hidden = !drop;
    if (!drop) { shownDrop = null; return; }
    if (shownDrop === drop && comparedCore === s.core && comparedMission === s.mission) return;
    const [name,rarity,,effect] = cores[drop.key];
    const equipped = s.core === drop.key;
    const card = $('dropCard');
    card.className = 'tier-' + rarity;
    $('dropTier').textContent = rarity + ' · Sector ' + drop.sector + (drop.rank === 1 ? ' · Discovered' : ' · Upgraded');
    $('dropTitle').textContent = name + ' · ' + drop.rank + '/3';
    $('dropEffect').textContent = effect(coreStrength(drop.rank));
    $('dropCompare').textContent = equipped ? 'Equipped' + (s.mission.build?.core !== s.core || s.mission.build.rank !== drop.rank ? ' next battle' : '') :
        'Equipped · ' + cores[s.core][0] + ' · ' + cores[s.core][3](coreStrength(s.cores[s.core]));
    $('equipDrop').hidden = equipped;
    $('collection').textContent = Object.keys(s.cores).length + '/' + Object.keys(cores).length + ' cores collected';
    if (shownDrop !== drop && clock.last - drop.at < 1000 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        card.animate([{opacity:.4,transform:'translateY(9px)'},{opacity:1,transform:'none'}],{duration:420});
        const gem = card.querySelector('.relic');
        for (let i = 0; i < 12; i++) {
            const particle = document.createElement('i');
            gem.append(particle);
            const angle = i * Math.PI / 6;
            const radius = i % 2 ? 24 : 35;
            const animation = particle.animate([
                { transform:'scale(1)', opacity:1 },
                { transform:'translate(' + Math.cos(angle)*radius + 'px,' + Math.sin(angle)*radius + 'px) scale(.2)', opacity:0 }
            ], { duration:750, easing:'ease-out' });
            animation.onfinish = () => particle.remove();
        }
    }
    shownDrop = drop;
    comparedCore = s.core;
    comparedMission = s.mission;
}
