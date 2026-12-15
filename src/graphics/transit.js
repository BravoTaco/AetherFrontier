// Visual-only warp arrival, formation deployment and post-battle departures.
// Keep the simulation clock authoritative: no added delays or reward changes.
import { W, H, T, clamp, mix, rnd } from './math.js?v=9.6.1';
import { angleDelta } from './heading.js?v=9.6.1';
export const ARRIVAL_SECONDS = .94;
const easeTransit = p => p*p*(3-2*p);
const transitIndex = u => Number(u.id.slice(1)) || 0;
export function arrivalPose(u, combat, formation, age, quality) {
    if(age >= ARRIVAL_SECONDS) return combat;
    const d = combat.d, facing = d > 0 ? 0 : Math.PI;
    // Stagger squadrons within the existing one-second deployment window.
    const delay = (transitIndex(u)%5)*.025 + (u.type==='fighter'?.075:0);
    const q = clamp((age-delay)/(.70-delay));
    const deploy = easeTransit(clamp((age-.48)/(ARRIVAL_SECONDS-.48)));
    const travel = quality==='calm' ? 38 : 104;
    const x = mix(formation.x - d*travel*(1-q)**3, combat.x, deploy);
    const y = mix(formation.y, combat.y, deploy);
    return {...combat,x,y,angle:facing+angleDelta(facing,combat.angle)*deploy,
        transit:{phase:'arrival',progress:q,alpha:easeTransit(clamp(q*3.5)),direction:facing,
            energy:Math.sin(Math.PI*q),deploy}};
}
export function departureWindow(m, wall) {
    if(!m.result) return null;
    const duration=m.result==='win'?950:750;
    const start=m.end-duration;
    if(wall<start) return null;
    return {start,progress:clamp((wall-start)/duration),duration};
}
export function departurePose(u, window, quality) {
    if(!window || u.hp<=0) return u;
    const delay=(transitIndex(u)%5)*.035;
    const p=clamp((window.progress-delay)/(1-delay));
    // Accelerate along the ship's current heading; no abrupt 180-degree turn.
    // Fade into a local jump point, so ships need not cross the whole screen.
    const angle=u.angle||0, distance=(quality==='calm'?24:190)*p*p*p;
    return {...u,x:u.x+Math.cos(angle)*distance,y:u.y+Math.sin(angle)*distance,
        transit:{phase:'departure',progress:p,alpha:1-easeTransit(clamp((p-.58)/.42)),direction:angle,
            energy:easeTransit(p)* (1-clamp((p-.88)/.12))}};
}
export function transitLabel(m,wall) {
    const age=(wall-m.start)/1000;
    if(m.result) return departureWindow(m,wall) ? (m.result==='win'?'FLEET WARP-OUT':'EMERGENCY WARP') : 'BATTLE COMPLETE';
    if(age<.48) return 'WARP ARRIVAL';
    if(age<ARRIVAL_SECONDS) return 'FORMATION DEPLOYMENT';
    return m.challenge?'CHALLENGE':'LIVE COMBAT';
}
export function drawWarp(c,u,quality,region) {
    const f=u.transit;
    if(!f||u.hp<=0||quality==='calm'||f.energy<.015) return;
    const col=u.id[0]==='A'?'#57f5eb':region===3?'#d38aff':'#ff6a83';
    const size=({fighter:16,frigate:25,flagship:27,dread:33}[u.type]||20)*u.k;
    const p=f.progress, e=f.energy;
    c.save();c.translate(u.x,u.y);c.rotate(f.direction);c.globalCompositeOperation='lighter';
    // An elongated blue-white lens and a narrow luminous core, not a full-screen flash.
    const len=size*(1.8+3.2*e), wid=size*(.20+.23*e);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,'#eaffffb0');g.addColorStop(.18,col+'a0');g.addColorStop(.56,col+'35');g.addColorStop(1,col+'00');
    c.save();c.scale(len,wid);c.globalAlpha=e*.7;c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
    const tail=c.createLinearGradient(-len,0,len*.24,0);tail.addColorStop(0,col+'00');tail.addColorStop(.75,col);tail.addColorStop(1,'#ffffff');
    c.globalAlpha=e*.82;c.strokeStyle=tail;c.lineWidth=Math.max(.6,u.k*1.5);c.beginPath();c.moveTo(-len,0);c.lineTo(len*.24,0);c.stroke();
    // Expanding local jump aperture and restrained motion streaks.
    c.globalAlpha=e*.55;c.strokeStyle=col;c.lineWidth=.85;
    c.beginPath();c.ellipse(-size*.35,0,size*(.14+.2*p),size*(.48+.7*p),0,0,T);c.stroke();
    if(quality==='high') {
        const seed=transitIndex(u)+ (u.id[0]==='A'?0:101);
        for(let i=0;i<5;i++) {
            const y=(rnd(seed*17+i*11)-.5)*size*1.65;
            const x=-len*(.45+rnd(seed*3+i*13)*.55);
            c.globalAlpha=e*(.15+.28*rnd(i+seed));c.lineWidth=.65;
            c.beginPath();c.moveTo(x,y);c.lineTo(x+size*(.5+e),y*.85);c.stroke();
        }
    }
    c.restore();
}
