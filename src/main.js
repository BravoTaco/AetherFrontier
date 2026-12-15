// Application entry point. Initialize saved state before starting the UI and clock.
import { s, clock, loadGame, persistGame } from './state.js?v=9.6.1';
import { $, say } from './dom.js?v=9.6.1';
import { catchup } from './simulation.js?v=9.6.1';
import { render, bindUI } from './ui.js?v=9.6.1-tactical-board';
import { startRenderer } from './graphics/renderer.js?v=9.6.1-tactical-board';
function save() {
    const ok = persistGame(clock.last);
    $('saveStatus').textContent = ok ? 'Progress saved on this device' : 'Storage unavailable · session only';
}
function tick() {
    let now = Date.now();
    catchup(clock.last, now);
    clock.last = now;
    render();
    if (now - clock.saved > 3000) {
        save();
        clock.saved = now;
    }
}
loadGame();
const now = Date.now();
const away = Math.min(28800, Math.max(0, (now - s.last) / 1000));
catchup(s.last, now);
if (away > 30)
    say('Welcome back! ' + Math.floor(away / 60) + 'm of automatic combat and production collected.');
clock.last = now;
clock.saved = now;
bindUI({ tick, save });
render();
save();
startRenderer();
setInterval(tick, 100);
document.addEventListener('visibilitychange', () => {
    tick();
    save();
});
window.addEventListener('pagehide', () => {
    tick();
    save();
});
