// Balance constants and data tables. Change these to tune the game.
const names = ['Rogue scout', 'Pirate squadron', 'Corrupted frigate', 'Void sentinel', 'Ancient warship', 'Aether overlord'];
const bossNames = ['Void Leviathan', 'Nebula Ghost Fleet', 'Relic Custodians', 'Corrupted Leviathan', 'Horizon Wardens', 'Core Sentinels'];
export const bossName = i => bossNames[Math.min(bossNames.length - 1, Math.floor(i / 10))];
export const foe = i => ({ name: (i + 1) % 5 === 0 ? 'BOSS · ' + bossName(i) : names[i % names.length] + (i >= names.length ? ' ' + (Math.floor(i / names.length) + 1) : ''), power: Math.ceil(10 * 1.30 ** i * (i === 4 ? 1.65 : i === 9 ? 1.85 : (i + 1) % 5 === 0 ? 1.25 : 1)), ore: i === 0 ? 18 : Math.ceil(11 * 1.22 ** i), aether: i === 0 ? 4 : Math.ceil(2.2 * 1.24 ** i), credits: Math.ceil(18 * 1.25 ** i) });
export const catalog = { drone: [25, 0, 0, 1.16], refinery: [55, 0, 0, 1.19], trade: [20, 10, 0, 1.20], laser: [40, 0, 0, 1.23], fighter: [35, 8, 30, 1.18], frigate: [100, 24, 95, 1.23], dread: [320, 75, 300, 1.28], research: [100, 35, 150, 1.35] };
export const STEP = 500;
export const MIN_BATTLE = 8000;
export const MAX_BATTLE = 45000;
export const VICTORY_MS = 1500;
export const classes = { flagship: { p: 10, h: 8, sh: 4, damage: 1, cd: 1, scale: 1.08 }, fighter: { p: 12, h: 7, sh: 4, damage: 1.09, cd: 1, scale: .59 }, frigate: { p: 45, h: 8, sh: 4, damage: 1, cd: 2, scale: .72 }, dread: { p: 180, h: 10, sh: 4, damage: .86, cd: 3, scale: .86 } };
export function enemyPlan(i) {
    if (i === 0)
        return { name: 'Scout patrol', rows: [['fighter', 3, 1]] };
    if (i < 3)
        return { name: 'Fighter patrol', rows: [['fighter', 4 + i * 2, 1]] };
    if (i === 3)
        return { name: 'Escort patrol', rows: [['fighter', 6, .55], ['frigate', 3, .45]] };
    let extra = Math.min(3, Math.floor(i / 10));
    let plans = [{ name: 'Balanced task force', rows: [['fighter', 8 + extra * 2, .35], ['frigate', 5 + extra, .35], ['dread', 3 + extra, .30]] }, { name: 'Interceptor swarm', rows: [['fighter', 10 + extra * 2, .50], ['frigate', 5 + extra, .30], ['dread', 2 + extra, .20]] }, { name: 'Siege flotilla', rows: [['fighter', 7 + extra * 2, .25], ['frigate', 7 + extra, .50], ['dread', 3 + extra, .25]] }];
    if ((i + 1) % 5 === 0)
        return { name: 'Boss armada', rows: [['fighter', 10 + extra * 2, .30], ['frigate', 6 + extra, .35], ['dread', 4 + extra, .35]] };
    return plans[i % 3];
}
