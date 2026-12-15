// Visual-only propulsion. Hull artwork, movement and combat stats remain unchanged.
import { clamp, mix } from './math.js?v=9.6.1';
import { angleDelta } from './heading.js?v=9.6.1';
// Nozzle coordinates in the original HD sprite, measured as fractions of its dimensions.
// The source crop hides the baked flames, not the engine housings. Keep original assets intact.
const ENGINE_ART = {
    fighter: { width: 56.8, left: -30.8, ratio: .5, cut: .13, ys: [.39,.60], radius: 1.8 },
    frigate: { width: 78.8, left: -42.6, ratio: .5, cut: .105, ys: [.397,.60], radius: 2.8 },
    dread: { width: 96, left: -51.1, ratio: 1/3, cut: .064, ys: [.27,.50,.73], radius: 2.7 },
    flagship: { width: 76, left: -41.2, ratio: .5, cut: .12, ys: [.415,.585], radius: 2.7 }
};
const ENGINE_COLORS = { allied: '#64ffed', hostile: '#ff627c', corrupted: '#d589ff' };
export function engineArt(type, faction) {
    return type === 'flagship' && faction !== 'allied' ? null : ENGINE_ART[type] || null;
}
export function engineFaction(u, region) {
    return u.id?.[0] === 'E' ? (region === 3 ? 'corrupted' : 'hostile') : 'allied';
}
export function engineNozzles(type, faction) {
    const a = engineArt(type,faction);
    if (!a) return [[-31,-5,2.8],[-31,5,2.8]];
    return a.ys.map(y=>[a.left+a.width*a.cut, (y-.5)*a.width*a.ratio,a.radius]);
}
const ENGINE_PROFILE = {
    fighter: { idle:.47, speed:155, turn:3.8, length:19 },
    frigate: { idle:.34, speed:50, turn:1.14, length:23 },
    flagship: { idle:.32, speed:65, turn:1.14, length:24 },
    dread: { idle:.27, speed:55, turn:.524, length:25 }
};
export function engineWorldPoint(u,x,y) {
    const c=Math.cos(u.angle||0),s=Math.sin(u.angle||0),k=u.k||1;
    return { x:u.x+(x*c-y*s)*k, y:u.y+(x*s+y*c)*k };
}
export function engineMotion(u, previous, dt) {
    const p=ENGINE_PROFILE[u.type]||ENGINE_PROFILE.fighter;
    if(!previous || dt<=0 || dt>.22) return { throttle:p.idle, turn:0, lateral:0, speed:0 };
    const vx=(u.x-previous.x)/dt,vy=(u.y-previous.y)/dt,angle=u.angle||0;
    const speed=Math.hypot(vx,vy), forward=vx*Math.cos(angle)+vy*Math.sin(angle);
    const lateral=(-vx*Math.sin(angle)+vy*Math.cos(angle));
    const turn=clamp(angleDelta(previous.angle,angle)/dt/p.turn,-1,1);
    const accel=clamp((speed-previous.speed)/dt/180,0,1);
    const target=clamp(p.idle+.60*clamp(Math.max(0,forward)/p.speed)+.17*accel+.10*Math.abs(turn),p.idle,1);
    const f=1-Math.exp(-dt*7);
    return {throttle:mix(previous.throttle,target,f),turn:mix(previous.turn,turn,f),lateral:mix(previous.lateral,clamp(lateral/p.speed,-1,1),f),speed};
}
export function updateEngines(ships,history,now,dt,quality,region) {
    for(const u of ships) {
        if(u.hp<=0){history.delete(u.id);continue;}
        const previous=history.get(u.id);
        const valid=previous&&dt>0&&dt<=.22;
        const state={...engineMotion(u,previous,dt),x:u.x,y:u.y,angle:u.angle||0,
            samples:valid?previous.samples:[],sampleAt:valid?previous.sampleAt:-Infinity};
        // Store world-space samples, so trails stay behind a turning ship rather than swiveling with it.
        const detailed=quality==='high'&&!u.visualSlot;
        const lifetime=detailed?.68:.42;
        state.samples=quality==='calm'||(u.visualSlot&&quality==='low')?[]:state.samples.filter(v=>now-v.at<lifetime);
        const interval=detailed?.065:.12;
        if(quality!=='calm'&&(!u.visualSlot||quality==='high')&&state.speed>5&&now-state.sampleAt>=interval){
            state.samples.push({at:now,points:engineNozzles(u.type,engineFaction(u,region)).map(([x,y])=>engineWorldPoint(u,x,y)),strength:state.throttle});
            state.sampleAt=now;
        }
        state.samples=state.samples.slice(detailed?-12:-5);
        history.set(u.id,state);u.engine=state;
    }
}
// A reusable textured plasma plume: one canvas per faction, no per-frame texture generation.
const plasmaTextures=new Map();
function engineTexture(faction) {
    if(plasmaTextures.has(faction))return plasmaTextures.get(faction);
    const cv=document.createElement('canvas');cv.width=128;cv.height=48;
    const c=cv.getContext('2d'),color=ENGINE_COLORS[faction];
    const g=c.createLinearGradient(0,0,128,0);
    g.addColorStop(0,color+'00');g.addColorStop(.38,color+'24');g.addColorStop(.75,color+'a0');g.addColorStop(1,'#eaffff');
    c.fillStyle=g;c.beginPath();c.moveTo(0,24);c.bezierCurveTo(36,20,70,2,128,7);c.lineTo(128,41);c.bezierCurveTo(70,46,36,28,0,24);c.fill();
    const core=c.createLinearGradient(24,0,128,0);
    core.addColorStop(0,color+'00');core.addColorStop(.58,color);core.addColorStop(1,'#ffffff');
    c.fillStyle=core;c.beginPath();c.moveTo(24,24);c.bezierCurveTo(62,22,93,12,128,16);c.lineTo(128,32);c.bezierCurveTo(93,36,62,26,24,24);c.fill();
    // Narrow translucent filaments give the stretched plume a layered, ionized appearance.
    c.strokeStyle='#eaffff70';c.lineWidth=1.4;
    for(const y of [20,28]){c.beginPath();c.moveTo(55,24);c.quadraticCurveTo(95,y,128,y);c.stroke();}
    plasmaTextures.set(faction,cv);return cv;
}
export function drawEnginePlasma(c,u,t,faction,quality) {
    const p=ENGINE_PROFILE[u.type]||ENGINE_PROFILE.fighter;
    const state=u.engine||{throttle:p.idle,turn:0,lateral:0};
    const texture=engineTexture(faction), nozzles=engineNozzles(u.type,faction);
    const phase=t*17+(Number(u.id?.slice(1))||0)*1.7;
    for(let i=0;i<nozzles.length;i++){
        const [x,y,r]=nozzles[i];
        const flicker=quality==='calm'?1:1+.075*Math.sin(phase+i*2.2)+.045*Math.sin(phase*1.83+i);
        const thrust=clamp(state.throttle+(y===0?0:Math.sign(y)*state.turn*.12),.16,1);
        const length=p.length*(.38+.85*thrust)*flicker;
        const width=r*(1.35+.55*thrust);
        c.save();c.globalAlpha*=.88+.12*thrust;
        c.drawImage(texture,x-length,y-width,length+1,width*2);
        if(quality==='high') { c.globalAlpha*=.45; c.drawImage(texture,x-length*.66,y-width*.48,length*.66+1,width*.96); }
        c.restore();
    }
    // Reaction-control jets oppose lateral motion / rotation at the hull's outer shoulders.
    if(quality==='calm')return;
    const art=engineArt(u.type,faction), half=(art?.width||65)*.5;
    const extent=(art?.width||65)*(art?.ratio||.5)*.32;
    const jets=[{v:state.turn+state.lateral*.5,x:half*.28},{v:-state.turn+state.lateral*.5,x:-half*.30}];
    for(const {v,x} of jets){
        const strength=clamp(Math.abs(v));if(strength<.15)continue;
        const side=-Math.sign(v),y=side*extent,L=(4+strength*8)*(quality==='high'?1:.8);
        c.save();c.translate(x,y);c.rotate(-side*Math.PI/2);c.globalAlpha*=strength*.8;
        c.drawImage(texture,-L,-1.2,L+1,2.4);c.restore();
    }
}
export function drawEngineTrails(c,ships,now,quality,region){
    if(quality==='calm')return;
    const life=quality==='high'?.68:.42;
    c.save();c.lineCap='round';
    for(const u of ships){
        const s=u.engine;if(!s||u.hp<=0||s.samples.length<2)continue;
        const color=ENGINE_COLORS[engineFaction(u,region)];
        for(let i=1;i<s.samples.length;i++){
            const a=s.samples[i-1],b=s.samples[i],fade=clamp(1-(now-b.at)/life);
            c.strokeStyle=color;c.lineWidth=(quality==='high'?1.7:1)*u.k;
            c.globalAlpha=fade*fade*b.strength*.26;
            for(let j=0;j<b.points.length;j++){
                c.beginPath();c.moveTo(a.points[j].x,a.points[j].y);c.lineTo(b.points[j].x,b.points[j].y);c.stroke();
            }
        }
    }
    c.restore();
}
