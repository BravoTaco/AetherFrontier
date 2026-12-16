// Resource flow display and stockpile warnings.
import { s } from './state.js?v=9.6.1';
import { farmPlan, farmSeconds, farmLoot } from './farming.js';
import { moduleStats } from './progression.js';
import { rates } from './economy.js?v=9.6.1';
import { $, formatCostValue } from './dom.js?v=9.6.1-compact-prices';
function costText(c) {
    return c.map((n, i) => n ? formatCostValue(n) + ' ' + ['ore', 'ae', 'cr'][i] : '').filter(Boolean).join(' · ');
}
function rateText(n) {
    n = Math.round(n * 100) / 100;
    return (n > 0 ? '+' : n < 0 ? '−' : '') + formatCostValue(Math.abs(n));
}
function showRate(id, n, suffix = '') {
    let el = $(id);
    el.textContent = rateText(n) + suffix;
    el.classList.remove('positive', 'negative', 'neutral');
    el.classList.add(n > 1e-7 ? 'positive' : n < -1e-7 ? 'negative' : 'neutral');
}
export function renderEconomy() {
    let r = rates();
    let o = r.oreIn - r.oreOut;
    let a = r.aeIn - r.aeOut;
    showRate('oreRate', o, '/s net');
    showRate('aetherRate', a, '/s net');
    showRate('creditRate', r.crIn, '/s net');
    const m=s.mission;
    const farming=m && !m.challenge && !m.expedition;
    const f=farmLoot(s.sector,farming ? m.gear : moduleStats(),farming ? m.patrol : farmPlan(s.sector));
    let avg = [f.ore / farmSeconds(s.sector), f.aether / farmSeconds(s.sector), f.credits / farmSeconds(s.sector)];
    $('combatAvg').textContent = avg.map(rateText).join(' / ');
    $('totalAvg').textContent = [o + avg[0], a + avg[1], r.crIn + avg[2]].map(rateText).join(' / ');
    for (let [k, v] of Object.entries({ oreIn: r.oreIn, oreOut: -r.oreOut, oreNet: o, aeIn: r.aeIn, aeOut: -r.aeOut, aeNet: a, crIn: r.crIn, crOut: 0, crNet: r.crIn }))
        showRate(k, v);
    for (let [id, k, name] of [['refineryToggle', 'refineryOn', 'Refineries'], ['tradeToggle', 'tradeOn', 'Trade beacons']]) {
        $(id).textContent = name + ': ' + (s[k] ? 'ON' : 'OFF');
        $(id).setAttribute('aria-pressed', String(s[k]));
    }
    $('oreWarning').textContent = r.oreDemand > r.oreIn ? (s.ore > 1e-7 ? '⚠ Ore stockpile draining. Refinery output will slow when empty.' : '⚠ Refineries starved of ore (' + rateText(r.oreOut).replace('+', '') + '/' + r.oreDemand + ' ore/s supplied).') : '';
    $('aeWarning').textContent = r.aeDemand > r.aeIn + 1e-7 ? (s.aether > 1e-7 ? '⚠ Aether stockpile draining. Trade output will slow when empty.' : '⚠ Trade beacons starved of aether (' + rateText(r.aeOut).replace('+', '') + '/' + r.aeDemand + ' aether/s supplied).') : '';
}
export { costText };

export function purchaseShortfall(cost) {
    const stock = [s.ore, s.aether, s.credits];
    return costText(cost.map((amount, i) => Math.max(0, Math.ceil(amount - stock[i] - 1e-8))));
}
export function showShortfall(button, cost) {
    const missing = cost && purchaseShortfall(cost);
    button.classList.toggle('shortfall', !!missing);
    if (!missing) return;
    const line = document.createElement('small');
    line.textContent = 'Still need ' + missing;
    button.append(line);
}
