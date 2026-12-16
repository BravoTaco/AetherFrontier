// Application entry point. Initialize saved state before starting the UI and clock.
import { s, clock, loadGame, persistGame } from './state.js?v=9.6.1';
import { $, say } from './dom.js?v=9.6.1';
import { advanceLive, restoreTimeline } from './timeline.js?v=9.6.1-workshop';
import { playBattleSounds } from './audio.js';
import { render, bindUI } from './ui.js?v=9.6.1-workshop';
import { startRenderer } from './graphics/renderer.js?v=9.6.1-workshop';
function save() {
    s.wallSaved = clock.wall;
    const ok = persistGame(clock.last);
    $('saveStatus').textContent = ok ? 'Progress saved on this device' : 'Storage unavailable · session only';
}
function tick() {
    let now = Date.now();
    const since = clock.last, discovery = s.discovery;
    advanceLive(Math.max(0, now - clock.wall), clock.visible);
    if (clock.visible) playBattleSounds(s.mission, since, discovery);
    clock.wall = now;
    clock.visible = !document.hidden;
    render();
    if (now - clock.saved > 3000) {
        save();
        clock.saved = now;
    }
}
loadGame();
const now = Date.now();
const away = restoreTimeline(now);
if (away > 30)
    say('Welcome back! ' + Math.floor(away / 60) + 'm of automatic combat and production collected.');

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
