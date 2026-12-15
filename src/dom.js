// Shared DOM access and display helpers.
export const $ = id => document.getElementById(id);
export const fmt = n => n >= 1000000 ? (n / 1000000).toFixed(1) + 'm' : n >= 10000 ? (n / 1000).toFixed(1) + 'k' : Math.floor(n).toLocaleString('en-US');
const compactPrice = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });
export function formatCostValue(amount, exact = false) {
    if (exact || amount < 10000 || !Number.isFinite(amount))
        return amount.toLocaleString('en-US');
    return amount < 1e15 ? compactPrice.format(amount) : amount.toExponential(2);
}
export function say(t) {
    $('status').textContent = t;
}
