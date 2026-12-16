import { s } from './state.js?v=9.6.1';
import { $, formatCostValue } from './dom.js?v=9.6.1-compact-prices';
import { sound } from './audio.js';
import { cores } from './loadout.js';
import { socketModule, socketBonuses, relicTraits, maxModuleRank, craftPrice, workshop, orders, medals, modules, equipmentSets, equipmentSlots, statLabels, moduleStats, modifyModule, claimGoal, goalStatus } from './progression.js';

let selectedSlot = 0, previousReady = new Set(), previousState;
const goalsList = {...orders,...medals};

function showPanel(tab, panel) {
    document.querySelector('[data-tab="'+tab+'"]').click();
    $(panel).open = true;
    renderProgression();
    $(panel).scrollIntoView({block:'start'});
}

export function bindProgression(act) {
    $('openGoals').onclick = () => showPanel('mission','goals');
    $('openForge').onclick = () => {
        if (s.workshop?.latest) selectedSlot = modules[s.workshop.latest.id][1];
        showPanel('fleet','forge');
    };
    for (const [group, entries] of Object.entries({orders,medals})) {
        for (const [id,[title,description,target,reward]] of Object.entries(entries)) {
            const row = document.createElement('article');
            row.id = 'goal-'+id;
            row.innerHTML = '<div><b>'+title+'</b><small>'+description+' · '+reward+' alloy</small><progress aria-label="'+title+'" max="'+target+'"></progress></div><button></button>';
            row.querySelector('button').onclick = () => act(() => {
                const amount = claimGoal(id);
                if (amount) {
                    $('claimMessage').textContent = title+' · +'+formatCostValue(amount)+' alloy';
                    sound('loot');
                }
            });
            $(group).append(row);
        }
    }
    for (const [slot,label] of equipmentSlots.entries()) {
        const button = document.createElement('button');
        button.textContent = label;
        button.onclick = () => { selectedSlot = slot; renderProgression(); };
        $('moduleTabs').append(button);
    }
    for (const [id,[name,,set]] of Object.entries(modules)) {
        const row = document.createElement('article');
        row.id = 'recipe-'+id;
        const [stat,bonus] = equipmentSets[set];
        row.innerHTML = '<b>'+name+'</b><div></div><small>'+set+' · 3 pieces grant +'+bonus+'% '+statLabels[stat]+'</small><footer></footer>';
        for (const action of ['equip','craft','fuse','recycle']) {
            const button = document.createElement('button');
            button.dataset.action = action;
            button.onclick = () => act(() => {
                const price = craftPrice(id);
                if (!modifyModule(id,action)) return;
                const equipped = workshop().slots.includes(id);
                const result = {equip:equipped?'Equipped next battle':'Removed next battle',craft:'Crafted · −'+price+' alloy',fuse:'Fused · Rank '+workshop().ranks[id],recycle:'Recycled · +4 alloy'};
                $('forgeMessage').textContent = name+' · '+result[action];
                sound('buy');
            });
            row.querySelector('footer').append(button);
        }
        const sockets=document.createElement('div');
        sockets.className='socket-options';
        for (const [stat,value] of Object.entries(socketBonuses)) {
            const button=document.createElement('button');
            button.textContent='+'+value+'% '+statLabels[stat];
            button.onclick=()=>act(()=>{
                if (socketModule(id,stat)) {
                    $('forgeMessage').textContent=name+' · Legendary '+statLabels[stat]+' bonus selected';
                    sound('legend');
                }
            });
            sockets.append(button);
        }
        row.append(sockets);
        $('recipes').append(row);
    }
    $('forge').ontoggle = $('goals').ontoggle = renderProgression;
}

function renderForge(w) {
    const gear = moduleStats();
    $('socketBalance').textContent=(w.blueprints||0)+' blueprints · '+(w.fragments||0)+' fragments';
    const deployed = s.mission.gear;
    const pending = deployed ? [...new Set([...Object.keys(gear),...Object.keys(deployed)])].some(key => gear[key] !== deployed[key]) : w.slots.some(Boolean);
    $('forgeDrop').textContent = w.latest ? 'Latest drop · '+modules[w.latest.id][0]+' · '+equipmentSlots[modules[w.latest.id][1]]+' · Sector '+w.latest.sector : 'Win a battle to recover your first module.';
    $('rack').textContent = ['Reactor · '+(cores[s.core]?.[0] || 'Empty'), ...w.slots.map((id,i)=>equipmentSlots[i]+' · '+(id ? modules[id][0]+' R'+w.ranks[id] : 'Empty'))].join('\n');
    const setNote = gear.set ? gear.set+' set · +'+equipmentSets[gear.set][1]+'% '+statLabels[equipmentSets[gear.set][0]] : 'Match three modules for a set bonus';
    $('gearStatus').textContent = setNote+' · '+(pending?'Changes deploy next battle':'Current deployment');
    for (const [i,b] of Array.from($('moduleTabs').children).entries()) b.setAttribute('aria-pressed',String(selectedSlot===i));
    for (const [id,[name,slot,,stat,amount]] of Object.entries(modules)) {
        const row = $('recipe-'+id);
        row.hidden = slot!==selectedSlot;
        if (row.hidden) continue;
        const rank = w.ranks[id] || 0, spare = w.spares[id] || 0;
        const equipped = w.slots[slot]===id;
        row.classList.toggle('installed',equipped);
        row.querySelector('b').textContent = (w.sockets?.[id]?'✦ Legendary ':'')+name+(equipped?' · Equipped':'');
        row.querySelector('div').textContent = (rank?'R'+rank+'/'+maxModuleRank:'Blueprint')+' · +'+amount*(rank||1)+'% '+statLabels[stat]+(rank && rank<maxModuleRank?' → '+amount*(rank+1)+'%':'')+' · '+spare+' spare';
        const socketPanel=row.querySelector('.socket-options');
        socketPanel.hidden=rank!==maxModuleRank;
        const selected=w.sockets?.[id];
        Object.keys(socketBonuses).forEach((stat,i)=>{
            const b=socketPanel.children[i];
            b.disabled=!selected && !(w.blueprints>=1 && w.fragments>=3 && w.alloy>=40);
            b.setAttribute('aria-pressed',String(selected===stat));
        });
        const [equip,craft,fuse,recycle] = row.querySelectorAll('button');
        equip.hidden = !rank;
        equip.textContent = equipped?'Remove':'Equip';
        craft.hidden = rank+spare>=maxModuleRank || (!!relicTraits[id] && !rank);
        if (relicTraits[id]) row.querySelector('div').textContent += ' · '+relicTraits[id];
        const price = craftPrice(id);
        craft.disabled = w.alloy<price;
        craft.textContent = (rank?'Craft spare':'Craft')+' · '+price+(craft.disabled?' (need '+(price-w.alloy)+')':'');
        fuse.hidden = !rank || rank===maxModuleRank;
        fuse.disabled = !spare;
        fuse.textContent = 'Fuse · 1 spare';
        recycle.hidden = !spare;
        recycle.textContent = 'Recycle · +4';
    }
}

export function renderProgression() {
    const w = workshop();
    if (previousState !== s) {
        previousState = s;
        previousReady.clear();
        $('progressNotice').textContent = $('forgeMessage').textContent = $('claimMessage').textContent = '';
    }
    const ready = new Set();
    let earned = 0;
    for (const id of Object.keys(goalsList)) {
        const {done,current,target,ready:count,payout} = goalStatus(id);
        if (count) {
            ready.add(id);
            if (!previousReady.has(id)) $('progressNotice').textContent = goalsList[id][0]+' complete · Claim +'+formatCostValue(payout)+' alloy';
        }
        if (done || (count && Object.hasOwn(medals,id))) earned++;
        if (!$('goals').open) continue;
        const row = $('goal-'+id);
        row.querySelector('progress').value = current;
        row.classList.toggle('earned',done);
        const button = row.querySelector('button');
        button.disabled = !count;
        button.textContent = done?'Claimed':count?'Claim +'+formatCostValue(payout):current+'/'+target;
    }
    if (![...ready].some(id=>!previousReady.has(id)) && ready.size<previousReady.size)
        $('progressNotice').textContent = ready.size ? ready.size+' rewards ready' : '';
    previousReady = ready;
    $('openGoals').textContent = 'Missions'+(ready.size?' · '+ready.size+' ready':' & achievements');
    $('openForge').textContent = 'Workshop · '+formatCostValue(w.alloy)+' alloy';
    $('claimCount').textContent = ready.size ? ready.size+' ready' : earned+' medals';
    $('medalTitle').textContent = 'Achievements · '+earned+'/'+Object.keys(medals).length;
    $('alloyCount').textContent = formatCostValue(w.alloy)+' alloy';
    $('moduleDrop').textContent = w.latest ? 'Sector '+w.latest.sector+' · '+modules[w.latest.id][0]+(w.latest.spare?' spare':' recovered') : '';
    if ($('forge').open) renderForge(w);
}
