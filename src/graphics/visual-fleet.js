// Presentation-only squadron expansion. Never put these units or events in the save.
export const VISUAL_MULTIPLIER = 3;
export function visualFleetCount(units) {
    return units.reduce((n,u)=>n+(u.type==='flagship'?1:VISUAL_MULTIPLIER),0);
}
// Existing combat IDs are retained for the first craft. Extra IDs are numeric so
// deterministic movement, warp staggering and propulsion continue to work.
export function visualCraftId(id,slot) {
    return slot===0?id:id[0]+(1000+Number(id.slice(1))*(VISUAL_MULTIPLIER-1)+slot-1);
}
function expandSide(units) {
    return units.flatMap(u=>Array.from({length:u.type==='flagship'?1:VISUAL_MULTIPLIER},(_,slot)=>({
        ...u,id:visualCraftId(u.id,slot),formationId:u.id,visualSlot:slot
    })));
}
export function expandVisualMission(m) {
    return {...m,allies:expandSide(m.allies),enemies:expandSide(m.enemies),visualFleet:true};
}
// Stable event identity is required for the renderer's cached projectile launch points.
const visualFlightCache = new WeakMap();
export function expandVisualEvents(events,map) {
    const flights=[],impacts=[];
    const replica=(id,slot)=>id&&(map[visualCraftId(id,slot)]?.id||id);
    for(const e of events) {
        if(e.flight) {
            const source=map[e.a];
            if(!source||source.type==='flagship'||e.kind==='barrage')continue;
            let copies=visualFlightCache.get(e);
            if(!copies) {
                copies=Array.from({length:VISUAL_MULTIPLIER-1},(_,i)=>{
                    const slot=i+1;
                    return {...e,a:replica(e.a,slot),b:replica(e.b,slot),visualOnly:true};
                });
                visualFlightCache.set(e,copies);
            }
            flights.push(...copies);
        } else if(e.kind==='shieldRestore'||(e.kind==='impact'&&(!e.splash||e.shieldBroken))) {
            const target=map[e.b];
            if(!target||target.type==='flagship')continue;
            for(let slot=1;slot<VISUAL_MULTIPLIER;slot++) {
                impacts.push({...e,a:replica(e.a,slot),b:replica(e.b,slot),
                    shieldSource:replica(e.shieldSource,slot),breakSource:replica(e.breakSource,slot),visualOnly:true});
            }
        }
    }
    return {flights,impacts};
}
// Spread dense squadrons into several staggered columns rather than piling hulls
// on top of each other. The single flagship remains deliberately prominent.
export function visualFormationLayout(type,index,count,total) {
    const maxRows=type==='fighter'?11:type==='frigate'?8:7;
    const columns=Math.max(1,Math.ceil(count/maxRows));
    const rows=Math.ceil(count/columns),col=Math.floor(index/rows),row=index%rows;
    const n=Math.min(rows,count-col*rows);
    const spacing=type==='fighter'?13:type==='frigate'?16:20;
    const x={flagship:27,dread:69,frigate:125,fighter:177}[type]+(col-(columns-1)/2)*spacing;
    const y=type==='flagship'?150:36+(row+.5)*248/n+(columns>1?(col%2-.5)*7:0);
    const scale=total>115?.44:total>75?.50:total>45?.57:total>24?.66:total>12?.78:.9;
    return {x,y,scale:type==='flagship'?Math.max(.68,scale):scale};
}
