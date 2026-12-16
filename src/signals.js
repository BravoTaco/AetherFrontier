import { s } from './state.js?v=9.6.1';
import { foe } from './config.js?v=9.6.1';

export const signals = [
    { name: 'Blockade runner', story: 'A courier is racing a closing jump gate.', goal: 'Win within 9 seconds', hint: 'Try Swarm with Plasma Coil.', resource: 'credits' },
    { name: 'Convoy distress', story: 'A mining convoy needs an escort through hostile space.', goal: 'Win with every formation alive', hint: 'Try Fortress and Titan Plating.', resource: 'ore' },
    { name: 'Ion harvest', story: 'A research vessel needs a charged shield grid to trap volatile ions.', goal: 'Win with at least 30% total shields', hint: 'Try Flux Siphon or time Shield Pulse.', resource: 'aether' },
    { name: 'Silent running', story: 'Smugglers need a patrol cleared without a command transmission.', goal: 'Win without commander abilities', hint: 'Try Siege with Storm Reactor.', resource: 'credits' }
];

export function resolveSignal(m, at) {
    if (m.contract) {
        const { id, amount } = m.contract;
        const { resource, name } = signals[id];
        const shields = m.allies.reduce((sum,u) => sum + u.shield, 0);
        const capacity = m.allies.reduce((sum,u) => sum + u.maxShield, 0);
        const passed = m.result === 'win' && [
            (m.resolvedAt ?? at) - m.start <= 9000,
            m.allies.every(u => u.hp > 0),
            shields >= capacity * .3,
            !m.commandUsed
        ][id];
        if (passed) {
            s[resource] += amount * 4;
            s.contractWins = (s.contractWins || 0) + 1;
        }
        s.signalReceipt = { name, resource, amount: passed ? amount * 4 : 0 };
        m.contract = null;
    }
    if (m.result !== 'win' || s.signal) return;
    // One pending choice at a time, including during offline simulation.
    s.signalWins = (s.signalWins || 0) + 1;
    if (s.signalWins < (s.signalInterval || 2)) return;
    const roll = Math.imul((at ^ (at >>> 16) ^ s.kills) | 0, 0x9e3779b1) >>> 0;
    const options = signals.map((_, i) => i).filter(i => i !== s.previousSignal);
    const id = options[roll % options.length];
    s.previousSignal = id;
    s.signalInterval = 4 + ((roll >>> 12) % 4);
    s.signalWins = 0;
    s.signal = { id, amount: foe(m.i)[signals[id].resource] * 2 };
}

export function chooseSignal(accept) {
    const offer = s.signal;
    if (!offer || offer.accepted) return;
    if (accept) {
        offer.accepted = true;
        return;
    }
    const { resource, name } = signals[offer.id];
    s[resource] += offer.amount;
    s.signalReceipt = { name, resource, amount: offer.amount };
    s.signal = null;
}
