// Research screen: build cards once, update live prices and bonuses without replacing controls.
import { s } from './state.js?v=9.5.0';
import { $, fmt, say } from './dom.js?v=9.5.0';
import { researchCatalog, techRank, techCost, buyTech, commandBuffs } from './research.js?v=9.5.0';
const researchPercent = n => Number((n * 100).toFixed(1)) + '%';
function techEffect(key, rank) {
    const def = researchCatalog[key];
    if (key === 'cooldown') return '−' + researchPercent(rank * def.step) + ' cooldown';
    if (key === 'potency') {
        const b = commandBuffs(rank, 0);
        return '+' + researchPercent(b.overcharge - 1) + ' overcharge · ' + researchPercent(b.restore) + ' shield restore · ' + researchPercent(b.barrage) + ' barrage';
    }
    return '+' + researchPercent(rank * def.step);
}
export function bindResearch(act) {
    const groups = ['Fleet systems', 'Ship specializations', 'Commander skills'];
    $('techList').innerHTML = groups.map(group => `<h3 class="list-heading">${group}</h3><div class="tech-grid">${Object.entries(researchCatalog).filter(([, d]) => d.group === group).map(([k,d]) => `<article class="tech-card"><div class="tech-head"><span class="tech-symbol" aria-hidden="true">${d.icon}</span><div><h3>${d.name}</h3><small>${d.description}</small></div><span class="tech-rank" id="tech-rank-${k}"></span></div><div class="tech-effects"><div><small>Current</small><strong id="tech-now-${k}"></strong></div><div><small>Next rank</small><strong id="tech-next-${k}"></strong></div></div><button class="tech-buy" data-tech="${k}" aria-label="Research ${d.name}"></button></article>`).join('')}</div>`).join('');
    document.querySelectorAll('[data-tech]').forEach(button => button.onclick = () => act(() => {
        const key = button.dataset.tech;
        if (buyTech(key)) say(researchCatalog[key].name + ' · rank ' + techRank(key) + ' researched.');
    }));
}
export function renderResearch() {
    $('techCredits').textContent = fmt(s.credits);
    $('techTotal').textContent = Object.keys(researchCatalog).reduce((n,k) => n + techRank(k), 0) + ' ranks unlocked';
    for (const [key, def] of Object.entries(researchCatalog)) {
        const rank = techRank(key), cost = techCost(key), maxed = rank >= def.max;
        const button = document.querySelector('[data-tech="' + key + '"]');
        if (!button) continue;
        $('tech-rank-' + key).textContent = 'RANK ' + rank;
        $('tech-now-' + key).textContent = techEffect(key, rank);
        $('tech-next-' + key).textContent = maxed ? 'Maximum' : techEffect(key, rank+1);
        button.disabled = maxed || s.credits < cost;
        button.textContent = maxed ? 'Fully researched' : 'Research · ' + (cost < 1e15 ? cost.toLocaleString('en-US') : cost.toExponential(3)) + ' cr';
    }
}
