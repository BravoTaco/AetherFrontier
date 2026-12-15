// Resource flow display and stockpile warnings.
import { s } from './state.js?v=9.6.1';
import { foe } from './config.js?v=9.6.1';
import { rates } from './economy.js?v=9.6.1';
import { $, fmt } from './dom.js?v=9.6.1';
function costText(c, exact = false) {
    return c.map((n, i) => n ? (exact ? n.toLocaleString('en-US') : fmt(n)) + ' ' + ['ore', 'ae', 'cr'][i] : '').filter(Boolean).join(' · ');
}
function rateText(n) {
    n = Math.round(n * 100) / 100;
    return (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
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
    let f = foe(s.sector);
    let avg = [f.ore / Math.max(8, s.battleSeconds), f.aether / Math.max(8, s.battleSeconds), f.credits / Math.max(8, s.battleSeconds)];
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
