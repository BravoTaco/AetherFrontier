import { s, clock } from './state.js?v=9.6.1';
import { $, formatCostValue } from './dom.js?v=9.6.1-compact-prices';
import { signals, chooseSignal } from './signals.js';

export function bindSignals(act) {
    $('takeSignal').onclick = () => act(() => chooseSignal(true));
    $('bankSignal').onclick = () => act(() => chooseSignal(false));
}

export function renderSignals(m) {
    const receipt = s.signalReceipt;
    $('objectiveProgress').hidden = !m.contract;
    const card = m.contract || s.signal;
    $('signalReceipt').hidden = !receipt;
    if (receipt) {
        const result = receipt.amount ? '+' + formatCostValue(receipt.amount) + ' ' + receipt.resource : 'Objective missed · No bonus';
        const message = receipt.name + ' · ' + result;
        if ($('signalReceipt').textContent !== message) $('signalReceipt').textContent = message;
    }
    $('signalCard').hidden = !card;
    if (!card) return '';
    const { name, story, goal, hint, resource } = signals[card.id];
    const prize = formatCostValue(card.amount * 4) + ' ' + resource;
    $('signalLabel').textContent = m.contract ? 'OBJECTIVE ACTIVE' : card.accepted ? 'NEXT CHALLENGE' : 'INCOMING SIGNAL';
    $('signalName').textContent = name;
    $('signalStory').textContent = story;
    $('signalGoal').textContent = goal + ' · +' + prize;
    $('signalHint').textContent = hint + (card.accepted ? '' : ' Take the objective for your next challenge or collect a smaller payout now.');
    $('signalChoices').hidden = !!card.accepted;
    $('takeSignal').textContent = 'Accept objective';
    $('bankSignal').textContent = 'Take ' + formatCostValue(card.amount) + ' ' + resource;
    if (!m.contract) return card.accepted ? 'Next challenge · ' + name + ' · ' + goal + ' for +' + prize : '';
    const elapsed = (m.resolvedAt ?? clock.last) - m.start;
    const progress = [
        Math.max(0, 9 - elapsed / 1000).toFixed(1) + 's left',
        m.allies.filter(u => u.hp > 0).length + '/' + m.allies.length + ' alive',
        Math.floor(100 * m.allies.reduce((n,u) => n + u.shield,0) / m.allies.reduce((n,u) => n + u.maxShield,0)) + '% shields',
        m.commandUsed ? 'Command detected' : 'Radio silent'
    ][card.id];
    $('signalGoal').textContent += ' · ' + progress;
    $('objectiveProgress').textContent = goal + ' · ' + progress;
    return name + ' · ' + goal + ' · ' + progress;
}
