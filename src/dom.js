// Shared DOM access and display helpers.
export const $ = id => document.getElementById(id);
export const fmt = n => formatCostValue(Math.floor(n));
const compactPrice = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });
export function formatCostValue(amount) {
    if (amount < 1000 || !Number.isFinite(amount))
        return amount.toLocaleString('en-US');
    return amount < 1e15 ? compactPrice.format(amount) : amount.toExponential(2);
}
export function say(t) {
    $('status').textContent = t;
}
