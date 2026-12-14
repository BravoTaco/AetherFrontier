// Shared DOM access and display helpers.
export const $ = id => document.getElementById(id);
export const fmt = n => n >= 1000000 ? (n / 1000000).toFixed(1) + 'm' : n >= 10000 ? (n / 1000).toFixed(1) + 'k' : Math.floor(n).toLocaleString('en-US');
export function say(t) {
    $('status').textContent = t;
}
