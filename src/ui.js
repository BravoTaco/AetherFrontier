import { battleSpoils } from './exploration.js';
import { bindGalaxy, renderGalaxy } from './galaxy.js';
import { bindProgression, renderProgression } from './progression-ui.js';
import { bindPresentation, renderPresentation } from './presentation.js?v=9.6.1-galaxy';
import { sound } from './audio.js';
import { bindSignals, renderSignals } from './signals-ui.js';
import { bindLoadout, renderLoadout } from './loadout-ui.js?v=9.6.1-cinema';
import { visualFleetCount } from './graphics/visual-fleet.js?v=9.6.1';
// Main management interface and player input.
import { s, clock, resetState } from './state.js?v=9.6.1';
import { $, fmt, say } from './dom.js?v=9.6.1';
import { foe, enemyPlan } from './config.js?v=9.6.1';
import { mastery, power, powerAt, recommended, level, alive, health } from './fleet.js?v=9.6.1-galaxy';
import { industryTier, costs, can, pay, purchaseQuote } from './economy.js?v=9.6.1';
import { costText, renderEconomy, showShortfall } from './economy-ui.js?v=9.6.1-cues';
import { startBattle } from './combat.js?v=9.6.1-galaxy';
import { ability } from './abilities.js?v=9.6.1-galaxy';
import { bindResearch, renderResearch } from './research-ui.js?v=9.6.1-galaxy';
import { bossMoveStatus, bossCounter, regionalTrait } from './boss.js?v=9.6.1-signals';
let renderedMission = null;
const batchSize = button => $(button.closest('#industry') ? 'industryBatch' : 'shipBatch').value;
function powerValue(gain,price) {
    const efficiency=price.map((cost,i)=>cost ? fmt(Math.round(gain*1000/cost))+' '+['ore','ae','cr'][i] : '').filter(Boolean);
    return '+'+fmt(gain)+' power · per 1K: '+efficiency.join(' / ');
}
export function render() {
    const [tier,scale]=industryTier();
    $('tierInfo').textContent=tier+' · ×'+scale+' production and processing capacity. Tier upgrades at Sectors 10, 20, 30 and 40.';
    $('mastery').textContent='Fleet mastery +'+mastery(s)+'% · +2% per 10 interceptors or 5 frigates, up to 20% per class. Efficiency compares power gained per 1K of each resource spent.';
    for (let k of ['ore', 'aether', 'credits'])
        $(k).textContent = fmt(s[k]);
    renderEconomy();
    renderLoadout();
    renderPresentation();
    renderProgression();
    renderResearch();
    $('industryBoost').textContent = ['drone','refinery','trade'].map((k,i) => ['Mining','Refining','Trade'][i]+' +'+25*Math.floor(s[k]/5)+'%').join(' · ');
    $('level').textContent = 'LVL ' + level();
    $('rank').textContent = fmt(s.xp) + ' XP';
    $('mine').textContent = 'Mine +' + (3 + s.laser * 3) + ' ore';
    $('refine').disabled = s.ore < 10;
    $('sell').disabled = s.aether < 5;
    for (let [id, k] of Object.entries({ dCount: 'drone', rCount: 'refinery', tCount: 'trade', lCount: 'laser', fCount: 'fighter', gCount: 'frigate', hCount: 'dread', researchCount: 'research' }))
        $(id).textContent = '×' + s[k];
    for (let b of document.querySelectorAll('[data-buy]')) {
        const quote = purchaseQuote(b.dataset.buy, batchSize(b));
        b.textContent = quote.unlock ? 'Unlocks at Sector ' + quote.unlock : !quote.quantity ? 'None affordable' :
            (quote.quantity > 1 ? 'Buy ×' + quote.quantity + ' · ' : '') + costText(quote.cost);
        b.disabled = !quote.affordable;
        showShortfall(b, !quote.unlock && b.disabled && (quote.quantity ? quote.cost : costs(b.dataset.buy)));
    }
    const rosterPower = power();
    $('power').textContent = fmt(rosterPower);
    const {quantity:engineering,cost:engineeringCost} = purchaseQuote('research', $('shipBatch').value);
    $('researchGain').textContent = engineering ? powerValue(powerAt(s.research + engineering) - rosterPower,engineeringCost) : 'No affordable levels';
    for (const type of ['fighter', 'frigate', 'dread']) {
        const {quantity, unlock, cost} = purchaseQuote(type, $('shipBatch').value);
        const after = powerAt(s.research, s.tech, { ...s, [type]: s[type] + quantity });
        $(type + 'PowerGain').textContent = unlock ? 'Base cost · ' + costText(costs(type)) : quantity ? powerValue(after-rosterPower,cost) : 'No affordable ships';
    }
    const ships = 1 + s.fighter + s.frigate + s.dread;
    $('fleetSummary').textContent = fmt(ships) + (ships === 1 ? ' ship' : ' ships') + ' · ' + fmt(rosterPower) + ' power';
    $('visualCount').textContent = 'Up to 31 combat formations · 91 visual spacecraft';
    let m = s.mission;
    let f = battleSpoils(m.i,m.gear,m.expedition,m.patrol);
    const pending = ships - m.allies.reduce((count, unit) => count + unit.weight, 0);
    $('pendingShips').hidden = pending <= 0;
    $('pendingShips').textContent = fmt(pending) + (pending === 1 ? ' ship deploys' : ' ships deploy') + ' next battle.';
    $('pendingEngineering').hidden = !m.pendingEngineering;
    $('sector').textContent = (m.patrol?.elite ? 'Elite · S' : 'Sector ') + ((m?.i ?? s.sector) + 1);
    $('highestSector').textContent = String(s.highest + 1).padStart(2, '0');
    renderGalaxy();
    $('enemy').textContent = (m.patrol?.elite ? 'ELITE PATROL · ' : m.expedition ? 'EXPEDITION · ' : m?.challenge ? 'CHALLENGE · ' : 'FARMING · ') + 'Sector ' + ((m?.i ?? s.sector) + 1) + ' · ' + f.name;
    $('enemyPower').textContent = 'Power ' + fmt(f.power);
    $('reward').textContent = 'Victory · ' + fmt(f.ore) + ' ore · ' + fmt(f.aether) + ' ae · ' + fmt(f.credits) + ' cr';
    let target = recommended();
    let n = s.highest + 1;
    const challengeBusy = m.challenge || s.queued || s.expeditionTarget != null;
    const busy = challengeBusy || s.farmTarget !== null;
    $('launch').disabled = busy;
    $('launch').textContent = s.expeditionTarget != null ? 'Expedition queued…' : m.challenge ? 'Challenging sector ' + (m.i + 1) + '…' : s.queued ? 'Sector ' + ((s.challengeTarget ?? n) + 1) + ' queued…' : s.farmTarget !== null ? 'Farm switch queued…' : 'Challenge sector ' + (target + 1) + ' · ' + fmt(foe(target).power) + ' power';
    $('launchNext').disabled = busy;
    $('launchNext').hidden = busy || target === n;
    $('launchNext').textContent = 'Challenge next sector ' + (n + 1) + ' · ' + fmt(foe(n).power) + ' power';
    const challengeTarget = m?.challenge ? m.i : s.queued ? (s.challengeTarget ?? n) : target;
    const skipped = challengeTarget - n;
    const opposingPower = foe(challengeTarget).power;
    const ratio = Math.round(rosterPower / opposingPower * 100);
    const gap = opposingPower - rosterPower;
    const matchup = 'Sector ' + (challengeTarget + 1) + ' · ' + ratio + '% of enemy power' +
        (gap > 0 ? ' · ' + fmt(gap) + ' power short.' : '.');
    const route = challengeBusy
        ? 'Victory unlocks Sector ' + (challengeTarget + 1) + (skipped > 0 ? ' and the intervening sectors.' : '.')
        : skipped > 0 ? 'Victory skips ' + skipped + (skipped === 1 ? ' sector.' : ' sectors.') : '';
    const challengeInfo = s.expeditionTarget != null ? 'Expedition queued for Sector '+(s.expeditionTarget+1)+'.' : s.farmTarget !== null ? 'Next battle farms Sector ' + (s.farmTarget + 1) + '.' :
        [matchup, route].filter(Boolean).join(' ');
    const objective = renderSignals(m);
    const briefing = [challengeInfo, regionalTrait(challengeTarget)].filter(Boolean).join(' ');
    $('skipInfo').textContent = briefing;
    $('missionChallengeInfo').textContent = [briefing, objective].filter(Boolean).join(' ');
    $('missionBar').style.width = m ? 100 * (1 - health(m.enemies)) + '%' : '0%';
    renderFarmPicker(challengeBusy);
    $('missionNote').textContent = fmt(s.kills) + ' victories · ' + fmt(s.losses) + ' defeats. ' + (s.queued ? 'Next battle challenges sector ' + ((s.challengeTarget ?? (s.highest + 1)) + 1) + '.' : m?.challenge ? 'Win to unlock this sector.' : 'Next enemy deploys automatically.');
    const assistedFarm = !m.expedition && !m.challenge && s.assistedFarms.includes(m.i);
    for (const id of ['combatFarmRisk', 'missionFarmRisk']) {
        $(id).hidden = !assistedFarm;
        if (assistedFarm)
            $(id).textContent = 'You used commander abilities in the Sector ' + (m.i + 1) +
                ' challenge. An automatic defeat here will send the fleet to a lower sector.';
    }
    renderTactics();
    const bossCue = (m.expedition && !m.result ? m.expedition.name : '') || bossMoveStatus(m, clock.last, s.stance) || (!m.result && regionalTrait(m.i)) || '';
    $('bossCue').hidden = !bossCue;
    if (bossCue && $('bossCue').textContent !== bossCue) {
        $('bossCue').textContent = bossCue;
        $('bossCue').classList.toggle('charging', !!m.bossMove && !m.bossMove.disrupted && clock.last < m.bossMove.readyAt);
    }
    renderStarterGoal(ships);
    if (m !== renderedMission && m.challenge && !$('combat').hidden) {
        const battlefield = $('battlefield').parentElement;
        const stickyHud = document.querySelector('.resources');
        if (!battlefield.closest('.cinema-expanded') && battlefield.getBoundingClientRect().top < stickyHud.getBoundingClientRect().bottom)
            battlefield.scrollIntoView({ block: 'start' });
    }
    renderedMission = m;
}
let farmOptionsHighest = -1;
let renderedFarm = -1;
function renderFarmPicker(busy) {
    $('farmMode').value=s.farmMode||'boss';
    $('patrolToggle').checked=!!s.elitePatrols;
    $('farmChain').textContent='Sector '+(s.sector+1)+' · '+fmt(s.farmChain?.i===s.sector?s.farmChain.wins:0)+' farm wins'+(s.mission.patrol?' · +'+s.mission.patrol.bonus+'% loot':'');
    const select = $('farmSector');
    if (farmOptionsHighest !== s.highest) {
        select.innerHTML = Array.from({ length: s.highest + 1 }, (_, i) =>
            '<option value="' + i + '">Sector ' + (i + 1) + ((i + 1) % 5 === 0 ? ' · Boss' : '') + '</option>').join('');
        farmOptionsHighest = s.highest;
        select.value = s.farmTarget ?? s.sector;
    }
    if (renderedFarm !== s.sector) {
        renderedFarm = s.sector;
        select.value = s.farmTarget ?? s.sector;
    }
    const selected = Number(select.value);
    select.disabled = busy;
    const button = $('setFarm');
    button.disabled = busy || (s.farmTarget === null ? selected === s.sector : selected === s.farmTarget);
    button.textContent = selected === s.sector ? 'Keep farming Sector ' + (selected + 1) : 'Queue Sector ' + (selected + 1) + ' farm';
    let best = -1;
    for (const [sector, result] of Object.entries(s.farmResults))
        if (result === 'win') best = Math.max(best, Number(sector));
    const proven = best < 0 ? 'No recorded unaided farming wins.' : 'Highest proven farm · Sector ' + (best + 1) + '.';
    const result = s.farmResults[selected];
    const history = result ? 'Last unaided battle at Sector ' + (selected + 1) + ': ' + (result === 'win' ? 'victory.' : 'defeat.') : '';
    $('farmHistory').textContent = [proven, history, s.farmTarget !== null ? 'Next farm · Sector ' + (s.farmTarget + 1) + '.' : ''].filter(Boolean).join(' ');
    $('combatFarmResult').textContent = [proven,$('farmChain').textContent].join(' ');
}
function renderStarterGoal(ships) {
    const show = s.highest === 0 && ships === 1;
    $('starterGoal').hidden = !show;
    $('quickChallenge').classList.toggle('primary', !show);
    if (!show)
        return;
    const cost = costs('fighter');
    const ready = can(cost);
    const missing = cost.map((amount, i) =>
        Math.max(0, Math.ceil(amount - s[['ore', 'aether', 'credits'][i]] - 1e-8)));
    $('starterProgress').textContent = ready
        ? 'Ready to build · ' + costText(cost)
        : 'Still needed: ' + costText(missing) + '. Auto combat brings in all three resources.';
    $('starterAction').textContent = ready ? 'Build interceptor' : 'Open Shipyard';
}
function renderTactics() {
    let m = s.mission;
    $('decoyCounter').hidden = m.i!==19 || !m.bossMove || !!m.result || clock.last>=m.bossMove.endsAt || s.stance==='heavy';
    const cue = bossCounter(m, clock.last, s.cooldowns);
    for (let [k, n] of [['boost', 'Overcharge'], ['brace', 'Shield pulse'], ['barrage', 'Barrage']]) {
        let sec = Math.ceil(Math.max(0, (s.cooldowns[k] || 0) - clock.last) / 1000);
        $(k).textContent = n + (sec ? ' · ' + sec + 's' : '');
        const button = $(k);
        button.disabled = !!m.result || sec > 0;
        button.classList.toggle('counter', cue?.key === k);
        if (cue?.key === k) {
            button.style.setProperty('--remaining', cue.fraction * 100 + '%');
            const line = document.createElement('small');
            line.textContent = cue.label + ' · ' + cue.seconds + 's' + (cue.active ? ' left' : '');
            button.append(line);
        }
    }
    $('stance').value = s.stance;
    const tactical = $('tacticalToggle').getAttribute('aria-pressed') === 'true';
    const count = units => tactical ? units.length : visualFleetCount(units);
    const unit = tactical ? ' formations' : ' craft';
    $('battleDetail').textContent = count(alive(m.allies)) + '/' + count(m.allies) + ' allied' + unit + ' · ' +
        count(alive(m.enemies)) + '/' + count(m.enemies) + ' hostile' + unit + (m.boss ? ' · BOSS PHASE ' + m.phase : '');
    $('hostileIntel').innerHTML = '<strong style="color:#ff9eb7">' + enemyPlan(m.i).name + '</strong><div style="display:flex;gap:5px;margin-top:6px">' + enemyPlan(m.i).rows.map(([k, n, share]) => {
        let a = m.enemies.filter(u => u.type === k);
        return '<div style="flex:1;min-width:0"><small>' + ({ fighter: 'Fighters', frigate: 'Frigates', dread: 'Dreads' }[k]) + '</small><div>' + alive(a).length + '/' + a.length + ' · ' + Math.round(share * 100) + '%</div><div style="height:3px;background:#382638;margin-top:4px"><div style="height:3px;background:#ff8ca9;width:' + Math.round(health(a) * 100) + '%"></div></div></div>';
    }).join('') + '</div><small>Shares of initial enemy power</small>';
    $('quickChallenge').textContent = $('launch').textContent;
    $('quickChallenge').disabled = $('launch').disabled;
    $('quickNext').textContent = $('launchNext').textContent;
    $('quickNext').disabled = $('launchNext').disabled;
    $('quickNext').hidden = $('launchNext').hidden;
}
function queueChallenge(target) {
    if (s.expeditionTarget == null && !s.mission?.challenge && !s.queued && s.farmTarget === null && target > s.highest) {
        s.queued = true;
        s.challengeTarget = target;
        say('Sector ' + (target + 1) + ' challenge queued after this battle.');
    }
}
let resetting = false;
export function bindUI({ tick, save }) {
    function act(fn) {
        tick();
        fn();
        render();
        save();
    }
    bindPresentation(act);
    bindProgression(act);
    bindGalaxy(act,queueChallenge);
    bindLoadout(act);
    bindSignals(act);
    function buy(k, selection = 1) {
        const quote = purchaseQuote(k, selection);
        if (quote.affordable) {
            pay(quote.cost);
            sound('buy');
            s[k] += quote.quantity;
            s.xp += 5 * quote.quantity;
            if (k === 'research') {
                s.mission.pendingEngineering = true;
                say('Fleet Engineering purchased. Takes effect next battle.');
            } else {
                say(quote.quantity > 1 ? quote.quantity + ' upgrades purchased.' : k === 'fighter' ? 'Interceptor built. Deploys next battle.' : 'Upgrade installed.');
            }
        }
    }
    bindResearch(act);
    $('refineryToggle').onclick = () => act(() => {
        s.refineryOn = !s.refineryOn;
        say('Refineries ' + (s.refineryOn ? 'enabled.' : 'paused. Ore is no longer consumed automatically.'));
    });
    $('tradeToggle').onclick = () => act(() => {
        s.tradeOn = !s.tradeOn;
        say('Trade beacons ' + (s.tradeOn ? 'enabled.' : 'paused. Aether is no longer consumed automatically.'));
    });
    $('mine').onclick = () => act(() => {
        s.ore += 3 + s.laser * 3;
        s.xp += 1;
    });
    $('refine').onclick = () => act(() => {
        if (s.ore >= 10) {
            s.ore -= 10;
            s.aether += 3;
            s.xp += 2;
        }
    });
    $('sell').onclick = () => act(() => {
        if (s.aether >= 5) {
            s.aether -= 5;
            s.credits += 30;
        }
    });
    document.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => act(() => buy(b.dataset.buy, batchSize(b))));
    for (const id of ['shipBatch', 'industryBatch']) $(id).onchange = () => render();
    $('starterAction').onclick = () => act(() => {
        if (can(costs('fighter')))
            buy('fighter');
        else
            document.querySelector('[data-tab="fleet"]').click();
    });
    document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
        document.querySelectorAll('[data-tab]').forEach(x => {
            x.classList.toggle('active', x === b);
            x.setAttribute('aria-pressed', String(x === b));
            $(x.dataset.tab).hidden = x !== b;
        });
        window.scrollTo(0, 0);
    });
    $('launch').onclick = () => act(() => queueChallenge(recommended()));
    $('launchNext').onclick = () => act(() => queueChallenge(s.highest + 1));
    $('quickNext').onclick = () => $('launchNext').click();
    $('farmMode').onchange=()=>{
        const value=$('farmMode').value;
        act(()=>s.farmMode=value);
    };
    $('patrolToggle').onchange=()=>{
        const checked=$('patrolToggle').checked;
        act(()=>s.elitePatrols=checked);
    };
    $('farmSector').onchange = () => render();
    $('setFarm').onclick = () => {
        const sector = Number($('farmSector').value);
        act(() => {
            if (s.expeditionTarget != null || s.mission.challenge || s.queued || !Number.isInteger(sector) || sector < 0 || sector > s.highest) return;
            s.farmTarget = sector === s.sector ? null : sector;
            say(s.farmTarget === null ? 'Farm switch canceled.' : 'Sector ' + (sector + 1) + ' farm queued after this battle.');
        });
    };
    for (let k of ['boost', 'brace', 'barrage'])
        $(k).onclick = () => act(() => ability(k, clock.last));
    $('decoyCounter').onclick = () => act(() => s.stance = 'heavy');
    $('stance').onchange = () => act(() => s.stance = $('stance').value);
    $('quickChallenge').onclick = () => $('launch').click();
    $('reset').onclick = () => {
        if (!resetting) {
            resetting = true;
            $('reset').textContent = 'Tap again to erase';
            setTimeout(() => {
                resetting = false;
                $('reset').textContent = 'Reset game';
            }, 4000);
            return;
        }
        resetState();
        clock.wall = clock.last = Date.now();
        startBattle(clock.last);
        resetting = false;
        $('reset').textContent = 'Reset game';
        $('missionNote').textContent = '';
        say('New frontier established.');
        render();
        save();
    };
}
