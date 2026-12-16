import { sound } from './audio.js';
import { showShortfall } from './economy-ui.js?v=9.6.1-cues';
// Research screen: live previews use the same calculation as combat recommendations.
import { s } from './state.js?v=9.6.1';
import { $, fmt, say, formatCostValue } from './dom.js?v=9.6.1-compact-prices';
import { researchCatalog, techRank, techQuote, buyTech, commandBuffs } from './research.js?v=9.6.1';
import { power, researchPowerPreview } from './fleet.js?v=9.6.1-workshop';
const researchPercent = n => Number((n * 100).toFixed(2)) + '%';
const exactPower = n => n.toLocaleString('en-US', { maximumFractionDigits: 0 });
let lastPurchase = null, purchaseState = null;
function techEffect(key, rank) {
    const def = researchCatalog[key];
    if (key === 'cooldown') return '−' + researchPercent(rank * def.step) + ' cooldown';
    if (key === 'potency') {
        const b = commandBuffs(rank, 0);
        return '+' + researchPercent(b.overcharge - 1) + ' overcharge · ' + researchPercent(b.restore) + ' shield restore · ' + researchPercent(b.barrage) + ' barrage';
    }
    return '+' + researchPercent(rank * def.step);
}
function powerMessage(key, gain) {
    if (key === 'cooldown' || key === 'potency') return 'Ability bonus · not included in passive fleet power';
    if (gain > 0) return '+' + exactPower(gain) + ' fleet power';
    if (['fighter', 'frigate', 'dread'].includes(key) && !s[key]) return 'Applies when you build this ship class';
    return 'Stat bonus · no whole-point power change at this rank';
}
function pulseResearchCard(element) {
    element.classList.remove('tech-purchased');
    // Restart the short, CSS-only highlight for consecutive purchases.
    void element.offsetWidth;
    element.classList.add('tech-purchased');
}
export function bindResearch(act) {
    const groups = ['Fleet systems', 'Ship specializations', 'Commander skills'];
    $('techList').innerHTML = groups.map(group => `<h3 class="list-heading">${group}</h3><div class="tech-grid">${Object.entries(researchCatalog).filter(([, d]) => d.group === group).map(([k,d]) => `<article class="tech-card" id="tech-card-${k}"><div class="tech-head"><span class="tech-symbol" aria-hidden="true">${d.icon}</span><div><h3>${d.name}</h3><small>${d.description}</small></div><span class="tech-rank" id="tech-rank-${k}"></span></div><div class="tech-effects"><div><small>Current</small><strong id="tech-now-${k}"></strong></div><div><small>Next rank</small><strong id="tech-next-${k}"></strong></div></div><div class="tech-preview"><div class="eyebrow">PURCHASE PREVIEW · FLEET POWER</div><div class="tech-comparison"><span id="tech-before-${k}"></span><span class="tech-arrow" aria-hidden="true">→</span><b id="tech-after-${k}"></b></div><small id="tech-delta-${k}" class="tech-delta"></small></div><button class="tech-buy" data-tech="${k}" aria-label="Research ${d.name}"></button><div class="tech-receipt" id="tech-receipt-${k}" role="status" hidden></div></article>`).join('')}</div>`).join('');
    $('techBatch').onchange = () => renderResearch();
    document.querySelectorAll('[data-tech]').forEach(button => button.onclick = () => act(() => {
        const key = button.dataset.tech;
        const before = power(), oldRank = techRank(key);
        if (!buyTech(key, $('techBatch').value)) return;
        sound('buy');
        if (lastPurchase) $('tech-receipt-' + lastPurchase.key).hidden = true;
        const after = power(), rank = techRank(key), gain = after - before;
        lastPurchase = { key, before, after, gain, rank };
        purchaseState = s;
        const receipt = $('tech-receipt-' + key);
        receipt.hidden = false;
        receipt.innerHTML = `<strong>✓ Research complete · rank ${oldRank} → ${rank}</strong><span>${powerMessage(key, gain)}</span><small>${gain > 0 ? exactPower(before) + ' → ' + exactPower(after) + ' power' : techEffect(key, oldRank) + ' → ' + techEffect(key, rank)}</small>`;
        pulseResearchCard($('tech-card-' + key));
        pulseResearchCard($('techPowerPanel'));
        say(researchCatalog[key].name + ' · rank ' + rank + ' · ' + powerMessage(key, gain) + '.');
    }));
}
export function renderResearch() {
    if (lastPurchase && purchaseState !== s) {
        $('tech-receipt-' + lastPurchase.key).hidden = true;
        lastPurchase = null;
    }
    $('techCredits').textContent = fmt(s.credits);
    const totalRanks = Object.keys(researchCatalog).reduce((n,k) => n + techRank(k), 0);
    $('techTotal').textContent = totalRanks + (totalRanks === 1 ? ' rank unlocked' : ' ranks unlocked');
    $('techPower').textContent = exactPower(power());
    $('techLastGain').hidden = !lastPurchase || lastPurchase.gain <= 0;
    if (lastPurchase && lastPurchase.gain > 0) $('techLastGain').textContent = '+' + exactPower(lastPurchase.gain);
    $('techPowerSummary').textContent = lastPurchase ? 'Last research: ' + researchCatalog[lastPurchase.key].name + ' · ' + (lastPurchase.gain > 0 ? exactPower(lastPurchase.before) + ' → ' + exactPower(lastPurchase.after) + ' power' : powerMessage(lastPurchase.key, lastPurchase.gain)) : 'Preview the exact power gained by researching each system.';
    for (const [key, def] of Object.entries(researchCatalog)) {
        const rank = techRank(key), maxed = rank >= def.max;
        const { quantity, cost: [, , credits], affordable } = techQuote(key, $('techBatch').value);
        const button = document.querySelector('[data-tech="' + key + '"]');
        if (!button) continue;
        $('tech-rank-' + key).textContent = 'RANK ' + rank;
        $('tech-now-' + key).textContent = techEffect(key, rank);
        $('tech-next-' + key).previousElementSibling.textContent = quantity > 1 ? 'Rank ' + (rank + quantity) : 'Next rank';
        $('tech-next-' + key).textContent = maxed ? 'Maximum' : quantity ? techEffect(key, rank + quantity) : '—';
        const { before, after, gain } = researchPowerPreview(key, quantity);
        $('tech-before-' + key).textContent = exactPower(before);
        $('tech-after-' + key).textContent = exactPower(after);
        const delta = $('tech-delta-' + key);
        delta.textContent = maxed ? 'Maximum rank reached' : quantity ? powerMessage(key, gain) : 'No affordable ranks';
        delta.classList.toggle('has-gain', !maxed && gain > 0);
        button.disabled = !affordable;
        button.textContent = maxed ? 'Fully researched' : !quantity ? 'No affordable ranks' :
            'Research' + (quantity > 1 ? ' ×' + quantity : '') + ' · ' + formatCostValue(credits) + ' cr';
        showShortfall(button, !maxed && !affordable && (quantity ? [0, 0, credits] : techQuote(key).cost));
    }
}
