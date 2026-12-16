import { forecastRoute } from './forecast.js';
import { s } from './state.js?v=9.6.1';
import { $, formatCostValue } from './dom.js?v=9.6.1-compact-prices';
import { foe } from './config.js?v=9.6.1';
import { recommended, power } from './fleet.js?v=9.6.1';
import { REGION_NAMES, regionForSector, environmentAssetsForRegion } from './graphics/background.js?v=9.6.1';
import { regionalTrait } from './boss.js?v=9.6.1-signals';
import { moduleStats } from './progression.js';
import { expeditionAt, queueExpedition, battleSpoils } from './exploration.js';

const positionsChart = [[10,24],[30,15],[50,23],[70,15],[90,26],[90,74],[70,85],[50,77],[30,85],[10,74],[30,49],[69,51]];
const chartOffset = j => j===10 ? 2 : j===11 ? 7 : j;
let chart, pick, branch, chartState, chartKey, zoom=1;
function selectSystem(i,side=false) {
    if (side && (pick!==i || !branch)) $('eliteRoute').checked = s.expeditionTarget===i ? !!s.eliteRoute : s.mission.expedition?.i===i && !!s.mission.expedition.elite;
    chart=Math.floor(i/10);
    pick=i;
    branch=side;
    renderGalaxy();
}
function zoomChart(level) {
    const viewport=$('mapWindow');
    const x=(viewport.scrollLeft+viewport.clientWidth/2)/(viewport.scrollWidth || 1);
    const y=(viewport.scrollTop+viewport.clientHeight/2)/(viewport.scrollHeight || 1);
    zoom=Math.max(1,Math.min(2,level));
    $('sectorMap').style.width=zoom*100+'%';
    $('sectorMap').style.height=zoom*100+'%';
    viewport.scrollLeft=x*viewport.scrollWidth-viewport.clientWidth/2;
    viewport.scrollTop=y*viewport.scrollHeight-viewport.clientHeight/2;
    $('zoomOut').disabled=zoom===1;
    $('zoomIn').disabled=zoom===2;
}
export function bindGalaxy(act,challenge) {
    $('chartAlert').onclick=()=>{
        document.querySelector('[data-tab="combat"]').click();
        $('signalCard').scrollIntoView({block:'center'});
    };
    $('chartPrev').onclick=()=>selectSystem((chart-1)*10);
    $('chartNext').onclick=()=>selectSystem((chart+1)*10);
    $('locateFleet').onclick=()=>{zoomChart(1);selectSystem(s.mission.i,!!s.mission.expedition);};
    $('zoomIn').onclick=()=>zoomChart(zoom+.5);
    $('zoomOut').onclick=()=>zoomChart(zoom-.5);
    const viewport=$('mapWindow');
    let drag;
    viewport.onpointerdown=e=>{
        if (zoom===1 || e.pointerType!=='mouse') return;
        drag={x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};
    };
    viewport.onpointermove=e=>{
        if (!drag || !e.buttons) return;
        if (Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5) return;
        viewport.setPointerCapture(e.pointerId);
        viewport.scrollLeft=drag.left+drag.x-e.clientX;
        viewport.scrollTop=drag.top+drag.y-e.clientY;
    };
    viewport.onpointerup=viewport.onpointercancel=()=>{drag=null;};
    $('eliteRoute').onchange=renderGalaxy;
    $('plotCourse').onclick=()=>{
        const i=pick, side=branch, elite=$('eliteRoute').checked;
        const unlocked=i<=s.highest;
        act(()=>{
            if (side && s.expeditionTarget===i) { s.expeditionTarget=null; s.eliteRoute=false; }
            else if (side) queueExpedition(i,elite);
            else if (!unlocked && i<=recommended()) challenge(i);
            else if (unlocked && !s.mission.challenge && !s.queued && s.expeditionTarget==null)
                s.farmTarget=i===s.sector?null:i;
        });
    };
}
function drawChart(first) {
    const board=$('sectorMap');
    const r=regionForSector(first);
    board.style.backgroundImage='linear-gradient(#040c1c55,#030b1b99),url("'+environmentAssetsForRegion(r)[0]+'")';
    let lines='';
    for(let j=1;j<12;j++) {
        const [x,y]=positionsChart[j];
        const [a,b]=positionsChart[j>=10?chartOffset(j):j-1];
        const open=first+chartOffset(j)<=s.highest;
        lines+='<line x1="'+a+'" y1="'+b+'" x2="'+x+'" y2="'+y+'" class="'+(open?'mapped ':'')+(j>9?'spur':'')+'"/>';
    }
    board.innerHTML='<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'+lines+'</svg>';
    positionsChart.forEach(([x,y],j)=>{
        const i=first+chartOffset(j);
        const side=j>=10;
        const button=document.createElement('button');
        button.style.left=x+'%';
        button.style.top=y+'%';
        button.className=side?'spur-node':(i+1)%5===0?'boss-node':'';
        button.onclick=()=>{
            selectSystem(i,side);
            const bottom=$('plotCourse').getBoundingClientRect().bottom;
            const edge=document.querySelector('.nav').getBoundingClientRect().top-8;
            if (bottom>edge) window.scrollBy(0,bottom-edge);
        };
        board.append(button);
    });
}
export function renderGalaxy() {
    if (chartState!==s) {
        chartState=s;
        $('eliteRoute').checked=!!(s.eliteRoute || s.mission.expedition?.elite);
        chartKey=null;
        pick=s.mission.i;
        branch=!!s.mission.expedition;
        chart=Math.floor(pick/10);
        zoomChart(1);
    }
    const first=chart*10, next=recommended(), m=s.mission;
    const key=[s.doctrine,s.core,s.cores[s.core],s.stance,s.tech.potency,JSON.stringify(s.workshop?.sockets),$('eliteRoute').checked,chart,pick,branch,m.i,m.challenge,m.patrol?.bonus,JSON.stringify(m.gear),!!m.expedition,s.highest,s.sector,s.queued,s.challengeTarget,s.farmTarget,s.expeditionTarget,next,power(),!!s.signal,s.signal?.accepted,s.expeditionReport,JSON.stringify(s.explored),JSON.stringify(s.workshop?.slots),JSON.stringify(s.workshop?.ranks)].join('|');
    if (key===chartKey) return;
    chartKey=key;
    if ($('sectorMap').dataset.chart!==String(chart)) {
        drawChart(first);
        $('sectorMap').dataset.chart=chart;
        zoomChart(1);
    }
    $('regionName').textContent=(regionForSector(first)+1)+' · '+REGION_NAMES[regionForSector(first)];
    $('regionRange').textContent='Sectors '+(first+1)+'–'+(first+10);
    $('chartPrev').disabled=!chart;
    $('chartNext').disabled=chart>=Math.max(5,Math.floor((s.highest+1)/10));
    const destination = s.expeditionTarget ?? s.farmTarget ?? (s.queued ? s.challengeTarget : null);
    const svg=$('sectorMap').querySelector('svg');
    svg.querySelector('.flight-path')?.remove();
    if (destination!=null && destination>=first && destination<first+10) {
        const from = s.expeditionTarget!=null ? destination-first : Math.max(0,Math.min(9,m.i-first));
        const to = s.expeditionTarget!=null ? (destination-first===2?10:11) : destination-first;
        const [a,b]=positionsChart[from], [x,y]=positionsChart[to];
        svg.insertAdjacentHTML('beforeend','<line class="flight-path" x1="'+a+'" y1="'+b+'" x2="'+x+'" y2="'+y+'"/>');
    }
    $('sectorMap').querySelectorAll('button').forEach((button,j)=>{
        const side=j>=10, i=first+chartOffset(j);
        const live=m.i===i && !!m.expedition===side;
        const queued=side?s.expeditionTarget===i:s.farmTarget===i || (s.queued && s.challengeTarget===i);
        const open=i<=s.highest;
        const tag=live?'Live':queued?'Queued':side?(open?(s.explored?.[i]?'Cleared':'Explore'):'Signal'):
            i===next?(s.signal?.accepted?'Mission':'Target'):(i+1)%5===0?'Boss':open?'Open':'Locked';
        button.classList.toggle('charted',open);
        button.classList.toggle('live',live);
        button.classList.toggle('recommended',!side && i===next);
        button.classList.toggle('plotted',queued);
        button.setAttribute('aria-pressed',String(i===pick&&side===branch));
        button.setAttribute('aria-label',(side?'Signal near sector ':'Sector ')+(i+1)+' · '+tag);
        button.innerHTML=(side?(open?'✦':'?'):i+1)+'<small>'+tag+'</small>';
    });
    const open=pick<=s.highest, event=branch?expeditionAt(pick,$('eliteRoute').checked):null;
    const hidden=branch&&!open;
    $('eliteChoice').hidden=!branch||!open;
    $('eliteRoute').disabled=s.expeditionTarget!=null||!!m.expedition;
    if (event) $('elitePrize').textContent='Elite · +50% enemy power · '+(event.region%2?'Ion Ward':'Arc Battery');
    const currentFarm=!branch && !m.expedition && !m.challenge && m.i===pick;
    const loot=currentFarm ? battleSpoils(pick,m.gear,null,m.patrol) : battleSpoils(pick,moduleStats(),event);
    const fmtN=formatCostValue;
    const ratio=power()/loot.power;
    const risk=ratio>=1.25?0:ratio>=1?1:ratio>=.8?2:3;
    const rating=$('routeRisk');
    rating.hidden=hidden;
    rating.dataset.risk=risk;
    rating.textContent=['Favorable','Contested','Dangerous','Overwhelming'][risk]+' · Fleet '+Math.round(ratio*100)+'% of enemy power';
    $('mapWindow').classList.toggle('surveying',branch);
    if (event && open) {
        const auto=forecastRoute(event,false), active=forecastRoute(event,true);
        rating.textContent='Auto · '+auto.label+' / Commands · '+active.label+' · '+Math.round(ratio*100)+'% power';
        rating.dataset.risk=auto.risk;
    }
    $('systemName').textContent=hidden?'Unknown signal':(currentFarm && m.patrol?.elite?'Elite patrol':event?.name || foe(pick).name)+' · S'+(pick+1);
    $('systemIntel').textContent=hidden?'Unlock Sector '+(pick+1)+' to identify this route.':event?
        event.hazard+' Forecast assumes ready abilities. '+event.multiplier+'× '+event.resource+'. '+(s.explored?.[pick]?'Cleared '+s.explored[pick]+' times.':'First win +'+event.bonus+' alloy.')+' Return to farm after one battle.':
        regionalTrait(pick) || (open?'Available for farming.':pick<=next?'Available to challenge.':'Advance through earlier sectors first.');
    $('systemRewards').textContent=hidden?'':fmtN(loot.power)+' power · '+fmtN(loot.ore)+' ore · '+fmtN(loot.aether)+' ae · '+fmtN(loot.credits)+' cr';
    const cancel=branch&&s.expeditionTarget===pick;
    const busy=m.challenge || s.queued || s.expeditionTarget!=null;
    const action=$('plotCourse');
    action.disabled=!cancel && (busy || (branch?(hidden || !!m.expedition || s.farmTarget!=null):
        open?(pick===(s.farmTarget??s.sector)):pick>next||s.farmTarget!=null));
    action.textContent=cancel?'Cancel expedition':hidden?'Uncharted':branch?(event.elite?'Queue elite':'Queue expedition'):!open?(pick<=next?'Challenge sector '+(pick+1):'Locked'):pick===s.sector?(s.farmTarget!=null?'Cancel farm switch':'Current farm'):'Farm sector '+(pick+1);
    $('courseStatus').textContent = destination!=null ?
        'Queued · '+(s.expeditionTarget!=null ? expeditionAt(destination,s.eliteRoute).name : (s.queued?'Challenge':'Farm')+' S'+(destination+1)) :
        m.expedition?'Exploring '+m.expedition.name:s.expeditionReport||'';
    $('chartAlert').textContent = s.signal ? (s.signal.accepted?'Mission on next challenge':'Incoming signal · Open Combat') : '';
    $('chartAlert').hidden = !s.signal;
}
