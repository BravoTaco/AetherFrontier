import { createBattle,stepBattle } from './combat.js?v=9.6.1-galaxy';
import { applyCommand } from './abilities.js?v=9.6.1-galaxy';
import { commandBuffs } from './research.js?v=9.6.1';
import { health } from './fleet.js?v=9.6.1-galaxy';
import { STEP } from './config.js?v=9.6.1';

// Run a detached battle without settling rewards, consuming a contract or changing cooldowns.
export function forecastRoute(event,active) {
    const m=createBattle(100000,false,null,event);
    const buff=commandBuffs();
    const used=new Set();
    while (!m.result) {
        const at=m.next;
        stepBattle(m,at);
        m.next+=STEP;
        if (!active || m.result) continue;
        for (const [key,ready] of [['boost',true],['brace',health(m.allies)<.75],['barrage',health(m.enemies)<.7]]) {
            if (ready && !used.has(key)) {
                applyCommand(m,key,at,buff,()=>{});
                used.add(key);
            }
        }
    }
    const risk=m.result==='win' ? health(m.allies)>.35?0:1 : health(m.enemies)<.2?2:3;
    return {risk,label:['Favorable','Close win','Close loss','Overwhelming'][risk]};
}
