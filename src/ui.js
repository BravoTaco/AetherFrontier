import { visualFleetCount } from './graphics/visual-fleet.js?v=9.6.0';
// Main management interface and player input.
import { s, clock, resetState } from './state.js?v=9.6.0';
import { $, fmt, say } from './dom.js?v=9.6.0';
import { foe, enemyPlan } from './config.js?v=9.6.0';
import { power, powerAt, recommended, level, alive, health } from './fleet.js?v=9.6.0';
import { costs, can, pay } from './economy.js?v=9.6.0';
import { costText, renderEconomy } from './economy-ui.js?v=9.6.0';
import { startBattle } from './combat.js?v=9.6.0';
import { ability } from './abilities.js?v=9.6.0';
import { bindResearch, renderResearch } from './research-ui.js?v=9.6.0';
export function render() {
    for (let k of ['ore', 'aether', 'credits'])
        $(k).textContent = fmt(s[k]);
    renderEconomy();
    renderResearch();
    $('level').textContent = 'LVL ' + level();
    $('rank').textContent = fmt(s.xp) + ' XP';
    $('mine').textContent = 'Mine +' + (3 + s.laser * 3) + ' ore';
    $('refine').disabled = s.ore < 10;
    $('sell').disabled = s.aether < 5;
    for (let [id, k] of Object.entries({ dCount: 'drone', rCount: 'refinery', tCount: 'trade', lCount: 'laser', fCount: 'fighter', gCount: 'frigate', hCount: 'dread', researchCount: 'research' }))
        $(id).textContent = '×' + s[k];
    for (let b of document.querySelectorAll('[data-buy]')) {
        let c = costs(b.dataset.buy);
        b.textContent = costText(c);
        b.disabled = !can(c);
    }
    $('power').textContent = fmt(power());
    $('researchGain').textContent = 'Next level: +' + fmt(powerAt(s.research + 1) - power()) + ' power';
    $('fleetSummary').textContent = fmt(1 + s.fighter + s.frigate + s.dread) + ' ships · ' + fmt(power()) + ' power';
    $('visualCount').textContent = 'Up to 31 combat formations · 91 visual spacecraft';
    let m = s.mission;
    let f = foe(m?.i ?? s.sector);
    let next = foe(s.sector + 1);
    $('sector').textContent = 'Sector ' + ((m?.i ?? s.sector) + 1);
    $('highestSector').textContent = String(s.highest + 1).padStart(2, '0');
    renderSectorMap();
    $('enemy').textContent = (m?.challenge ? 'CHALLENGE · ' : 'FARMING · ') + 'Sector ' + ((m?.i ?? s.sector) + 1) + ' · ' + f.name;
    $('enemyPower').textContent = 'Power ' + fmt(f.power);
    $('reward').textContent = 'Every battle: ' + fmt(f.ore) + ' ore · ' + fmt(f.aether) + ' ae · ' + fmt(f.credits) + ' cr';
    let target = recommended();
    let n = s.highest + 1;
    let busy = !!m?.challenge || !!s.queued;
    $('launch').disabled = busy;
    $('launch').textContent = m?.challenge ? 'Challenging sector ' + (m.i + 1) + '…' : s.queued ? 'Sector ' + ((s.challengeTarget ?? n) + 1) + ' queued…' : 'Challenge sector ' + (target + 1) + ' · ' + fmt(foe(target).power) + ' power';
    $('launchNext').disabled = busy;
    $('launchNext').hidden = target === n;
    $('launchNext').textContent = 'Challenge next sector ' + (n + 1) + ' · ' + fmt(foe(n).power) + ' power';
    $('skipInfo').textContent = target > n ? 'Skip ' + (target - n) + ' sectors on victory · actual battle required' : 'Recommended sector uses your fleet power; victory is not guaranteed.';
    $('missionBar').style.width = m ? 100 * (1 - health(m.enemies)) + '%' : '0%';
    $('prev').disabled = s.sector === 0 || !!m?.challenge || s.queued;
    $('next').disabled = s.sector >= s.highest || !!m?.challenge || s.queued;
    $('missionNote').textContent = fmt(s.kills) + ' victories · ' + fmt(s.losses) + ' defeats. ' + (s.queued ? 'Next battle challenges sector ' + ((s.challengeTarget ?? (s.highest + 1)) + 1) + '.' : m?.challenge ? 'Win to unlock this sector.' : 'Next enemy deploys automatically.');
    renderTactics();
}
let mapSignature = '';
function renderSectorMap() {
    const signature = `${s.sector}:${s.highest}:${s.mission?.i}`;
    if (mapSignature === signature) return;
    mapSignature = signature;
    const first = Math.max(0, s.highest - 3);
    $('sectorMap').innerHTML = Array.from({length: 6}, (_, offset) => {
        const i = first + offset;
        const status = i === s.mission?.i ? 'engaged' : i <= s.highest ? 'unlocked' : 'locked';
        return `<div class="sector-node ${status}"><b>${String(i + 1).padStart(2,'0')}</b><small>${(i+1)%5===0?'BOSS':status==='engaged'?'LIVE':status==='unlocked'?'OPEN':'LOCKED'}</small></div>`;
    }).join('');
}
function renderTactics() {
    let m = s.mission;
    for (let [k, n] of [['boost', 'Overcharge'], ['brace', 'Shield pulse'], ['barrage', 'Barrage']]) {
        let sec = Math.ceil(Math.max(0, (s.cooldowns[k] || 0) - clock.last) / 1000);
        $(k).textContent = n + (sec ? ' · ' + sec + 's' : '');
        $(k).disabled = !!m.result || sec > 0;
    }
    $('stance').value = s.stance;
    $('battleDetail').textContent = visualFleetCount(alive(m.allies)) + '/' + visualFleetCount(m.allies) + ' allied craft · ' + visualFleetCount(alive(m.enemies)) + '/' + visualFleetCount(m.enemies) + ' hostile craft' + (m.boss ? ' · BOSS PHASE ' + m.phase : '');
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
    if (!s.mission?.challenge && !s.queued && target > s.highest) {
        s.queued = true;
        s.challengeTarget = target;
        say('Sector ' + (target + 1) + ' challenge queued after this battle.');
    }
}
function switchFarm(i) {
    s.sector = i;
    startBattle(Date.now());
    say('Auto farming sector ' + (i + 1) + '.');
}
let resetting = false;
export function bindUI({ tick, save }) {
    function act(fn) {
        tick();
        fn();
        render();
        save();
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
    document.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => act(() => {
        let k = b.dataset.buy;
        let c = costs(k);
        if (can(c)) {
            pay(c);
            s[k]++;
            s.xp += 5;
            say('Upgrade installed.');
        }
    }));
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
    $('prev').onclick = () => act(() => {
        if (!s.mission?.challenge && !s.queued && s.sector > 0)
            switchFarm(s.sector - 1);
    });
    $('next').onclick = () => act(() => {
        if (!s.mission?.challenge && !s.queued && s.sector < s.highest)
            switchFarm(s.sector + 1);
    });
    for (let k of ['boost', 'brace', 'barrage'])
        $(k).onclick = () => act(() => ability(k, clock.last));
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
        clock.last = Date.now();
        startBattle(clock.last);
        resetting = false;
        $('reset').textContent = 'Reset game';
        $('missionNote').textContent = '';
        say('New frontier established.');
        render();
        save();
    };
}
