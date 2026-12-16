import { farmLoot } from './farming.js';
import { s } from './state.js?v=9.6.1';
import { foe } from './config.js?v=9.6.1';
import { victoryLoot, workshop, receiveModule, modules } from './progression.js';

const anomalies = [
    ['Asteroid belt','Every 3s, debris removes 8% of remaining hull from both fleets.','ore'],
    ['Ion storm','Every 3s, shields alternate between half charge and a 25% recharge on both sides.','aether'],
    ['Sunken archive','Archivists rebuild 15% of their shields every 4s. Recover a Rail Array on victory.','credits'],
    ['Blight nursery','Hostiles regenerate 5% of maximum hull every 3s.','aether'],
    ['Gravity well','All projectiles take an extra half second to arrive.','ore'],
    ['Core breach','Hostile shots deal 20% more damage. Recover a Storm Reactor rank or 10 alloy at max rank.','credits']
];
export function expeditionAt(i,elite=false) {
    if (!Number.isInteger(i) || i<0 || i%5!==2) return null;
    const region = Math.min(5,Math.floor(i/10));
    const [name,hazard,resource] = anomalies[region];
    const deep = i%10===7;
    return {i,region,elite,name:(elite?'Elite · ':'')+(deep?'Deep ':'')+name,hazard,resource,
        power:Math.ceil(foe(i).power*(deep?1.45:1.2)*(elite?1.5:1)), multiplier:deep?5:3, bonus:deep?12:6};
}
export function queueExpedition(i,elite=false) {
    if (!expeditionAt(i) || i>s.highest || s.queued || s.mission.challenge || s.mission.expedition || s.farmTarget!=null || s.expeditionTarget!=null) return false;
    s.expeditionTarget=i;
    s.eliteRoute=elite;
    return true;
}
export function battleSpoils(i,gear,expedition,patrol) {
    if (patrol) return farmLoot(i,gear,patrol);
    const reward = victoryLoot(foe(i),gear);
    if (expedition) {
        reward[expedition.resource] *= expedition.multiplier;
        reward.power = expedition.power;
    }
    return reward;
}
export function stepExpedition(m,at) {
    if (!m.expedition) return;
    const region=m.expedition.region;
    const age=at-m.start;
    if (region>3 || age%(region===2?4000:3000)) return;
    const units=region<2?[...m.allies,...m.enemies]:m.enemies;
    for (const u of units) {
        if (u.hp<=0) continue;
        const shieldBefore=u.shield;
        if (region===0) u.hp*=.92;
        if (region===1) u.shield=age%6000 ? u.shield*.5 : Math.min(u.maxShield,u.shield+.25*u.maxShield);
        if (region===2) u.shield=Math.min(u.maxShield,u.shield+.15*u.maxShield);
        if (region===3) u.hp=Math.min(u.maxHp,u.hp+.05*u.maxHp);
        if (u.shield>shieldBefore) m.events.push({kind:'shieldRestore',at,b:u.id,shieldBefore,shieldAfter:u.shield});
    }
    m.pulse={at,text:['Debris strike · Both fleets',age%6000?'Ion storm · Shields halved':'Ion storm · Recharge','Archive · Shields restored','Blight · Hull regeneration'][region]};
}
export function settleExpedition(m) {
    if (!m.expedition) return;
    const {i,name,bonus,region}=m.expedition;
    s.explored ??= {};
    let result = 'Retreat';
    if (m.result==='win') {
        const alloy = s.explored[i] ? 0 : bonus;
        workshop().alloy+=alloy;
        s.explored[i]=(s.explored[i]||0)+1;
        result = 'Victory'+(alloy?' · +'+alloy+' first-clear alloy':'');
        if (m.expedition.elite) {
            const id=region%2?'ward':'burst';
            const spare=!!workshop().ranks[id];
            receiveModule(id);
            workshop().latest={id,spare,sector:i+1};
            result+=' · '+modules[id][0];
        }
        if (region===2) { receiveModule('rail'); result+=' · Rail Array'; }
        if (region===5 && m.overflowCore) { workshop().alloy+=10; result+=' · +10 alloy'; }
        else if (region===5) result+=' · Storm Reactor';
    }
    s.expeditionReport = name+' · S'+(i+1)+' · '+result;
}
