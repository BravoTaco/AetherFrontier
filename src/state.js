// The single authoritative game state and save format.
const KEY = 'aether-frontier-v1';
const fresh = () => ({ cores: {}, core: null, doctrine: null, discovery: null, ore: 0, aether: 0, credits: 0, drone: 0, refinery: 0, trade: 0, laser: 0, research: 0, tech: {}, fighter: 0, frigate: 0, dread: 0, xp: 0, unlocked: 0, sector: 0, mission: null, refineryOn: true, tradeOn: true, last: Date.now(), version: 7, kills: 0, queued: false, challengeTarget: null, highest: 0, losses: 0, stance: "balanced", cooldowns: {}, battleSeconds: 12, assistedFarms: [], farmResults: {}, farmTarget: null });
export let s = fresh();
let storage = true;
export function loadGame() {
    try {
        let x = localStorage.getItem(KEY);
        if (x) {
            let old = JSON.parse(x);
            s = { ...s, ...old };
            if (old.version !== 7) {
                if (old.version !== 4 && old.version !== 5 && old.version !== 6) {
                    s.highest = Math.max(0, (old.unlocked || 0) - 1);
                    s.sector = Math.min(s.highest, old.sector || 0);
                }
                s.mission = null;
                s.queued = false;
                s.challengeTarget = null;
                s.version = 7;
            }
        }
    }
    catch (e) {
        storage = false;
    }
}
export function resetState() {
    s = fresh();
}
export function persistGame(now) {
    s.last = now;
    try {
        localStorage.setItem(KEY, JSON.stringify(s));
    }
    catch (e) {
        storage = false;
    }
    return storage;
}
export const clock = { last: 0, saved: 0 };
