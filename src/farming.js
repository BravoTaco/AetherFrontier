import { s } from './state.js?v=9.6.1';
import { foe } from './config.js?v=9.6.1';
import { victoryLoot, moduleStats } from './progression.js';

export function farmPlan(i) {
    const streak = s.farmChain?.i === i ? s.farmChain.wins : 0;
    const elite = !!s.elitePatrols && i>=19 && streak%5===4;
    return { elite, bonus: (i>=19 ? Math.min(25,streak*5) : 0) + (elite ? 75 : 0) };
}
export function farmSeconds(i) {
    return s.farmTimes?.[i] || Math.max(8,s.battleSeconds);
}
export function farmLoot(i, gear, plan) {
    const reward = victoryLoot(foe(i),gear);
    if (!plan) return reward;
    if (plan.elite) reward.power=Math.ceil(reward.power*1.2);
    for (const key of ['ore','aether','credits']) reward[key]+=Math.floor(reward[key]*plan.bonus/100);
    return reward;
}
export function settleFarm(m,at) {
    const win=m.result==='win';
    const wins=s.farmChain?.i===m.i?s.farmChain.wins:0;
    s.farmChain={i:m.i,wins:win?wins+1:0};
    if (m.patrol?.elite) return;
    if (m.commandUsed) return;
    s.farmResults[m.i]=win?'win':'loss';
    if (win) {
        s.farmTimes ??= {};
        const seconds=Math.max(8,(at-m.start)/1000);
        s.farmTimes[m.i]=(s.farmTimes[m.i] || seconds)*.7+seconds*.3;
        s.assistedFarms=s.assistedFarms.filter(i=>i!==m.i);
    }
}
export function preferredFarm(m) {
    const mode=s.farmMode || 'boss';
    if (mode==='newest' || (mode==='boss' && !(m.boss && m.commandUsed))) return m.i;
    const proven=Object.keys(s.farmResults).map(Number).filter(i=>i<=s.highest && s.farmResults[i]==='win');
    if (!proven.length) return s.sector;
    if (mode!=='yield') return Math.max(...proven);
    const gear=moduleStats();
    const score=i=>{
        const f=victoryLoot(foe(i),gear);
        return (f.ore+f.aether+f.credits)/farmSeconds(i);
    };
    return proven.reduce((a,b)=>score(b)>score(a)?b:a);
}
