import { s } from './state.js?v=9.6.1';

let audioContext, output, previousVolume;
const levels = () => s.muted ? 0 : (s.volume ?? 35) / 100;
export function unlockAudio() {
    if (!window.AudioContext) return;
    if (!audioContext) {
        audioContext = new AudioContext();
        output = audioContext.createGain();
        output.connect(audioContext.destination);
        output.gain.value = levels();
    }
    if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
}
export function updateVolume() {
    if (!output || previousVolume === levels()) return;
    previousVolume = levels();
    output.gain.setTargetAtTime(previousVolume, audioContext.currentTime, .015);
}

function tone(hz, end, duration, volume, type = 'sine', delay = 0) {
    const c = audioContext;
    const t = c.currentTime + delay;
    const env = c.createGain();
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(hz,t);
    osc.frequency.exponentialRampToValueAtTime(end,t+duration);
    env.gain.setValueAtTime(.0001,t);
    env.gain.exponentialRampToValueAtTime(volume,t+.008);
    env.gain.exponentialRampToValueAtTime(.0001,t+duration);
    osc.connect(env).connect(output);
    osc.start(t);
    osc.stop(t+duration);
}
export function sound(kind) {
    if (!audioContext || !levels() || document.hidden) return;
    switch (kind) {
        case 'buy': tone(480,720,.14,.16); tone(960,960,.2,.1,'sine',.07); break;
        case 'break': tone(1500,140,.28,.10,'triangle'); break;
        case 'shield': tone(330,490,.12,.08); break;
        case 'heavy': tone(170,32,.28,.20,'triangle'); break;
        case 'laser': tone(850,230,.12,.055,'triangle'); break;
        case 'blast': tone(115,23,.48,.24,'triangle'); tone(62,27,.25,.07,'sawtooth'); break;
        case 'victory':
            sound('blast');
            tone(140,25,1.1,.32,'triangle',.14);
            [220,330,440,660].forEach((f,i)=>tone(f,f,.75,.14,'sine',.22+i*.105));
            break;
        case 'loot':
        case 'legend':
            (kind === 'legend' ? [523,659,784,1047,1319] : [659,988]).forEach((f,i)=>tone(f,f,.55,.13,'sine',i*.085));
    }
}

let lastBeat = 0;
export function playBattleSounds(m, since, discovery) {
    if (!audioContext || document.hidden) return;
    if (s.discovery && s.discovery !== discovery) sound(s.discovery.key === 'arc' ? 'legend' : 'loot');
    if (m.result === 'win' && m.boss && m.resolvedAt > since) return sound('victory');
    if (performance.now() - lastBeat < 115) return;
    const events = m.events.filter(e => e.at > since);
    const death = [...m.allies,...m.enemies].some(u=>u.dead > since);
    const effect = death ? 'blast' : events.some(e=>e.shieldBroken) ? 'break' :
        events.some(e=>e.flight && ['frigate','dread','barrage'].includes(e.kind)) ? 'heavy' :
        events.some(e=>e.flight) ? 'laser' : events.some(e=>e.kind==='impact' && e.shield) ? 'shield' : null;
    if (effect) {
        lastBeat = performance.now();
        sound(effect);
    }
}
