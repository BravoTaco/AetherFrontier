// Layered regional scenery. All motion uses a presentation clock, never battle age.
import { W, H, T, rnd, clamp } from './math.js?v=9.5.7';
import { $ } from '../dom.js?v=9.5.7';
import { glow } from './primitives.js?v=9.5.7';
export const REGION_NAMES = ['Outer Frontier', 'Aether Nebula', 'Forgotten Civilization', 'Corrupted Expanse', 'Event Horizon', 'Ancient Aether Core'];
const farUrls = [
    "assets/environments/frontier-far-0-v957.webp", "assets/environments/frontier-far-1-v957.webp",
    "assets/environments/frontier-far-2-v957.webp", "assets/environments/frontier-far-3-v957.webp",
    "assets/environments/frontier-far-4-v957.webp", "assets/environments/frontier-far-5-v957.webp"
];
const layerUrls = {
    cyan: ["assets/environments/frontier-outpost-v957.webp", "assets/environments/frontier-station-v957.webp", "assets/environments/frontier-gate-v957.webp", "assets/environments/frontier-rock-a-v957.webp", "assets/environments/frontier-rock-b-v957.webp", "assets/environments/frontier-rock-c-v957.webp"],
    violet: ["assets/environments/frontier-outpost-violet-v957.webp", "assets/environments/frontier-station-violet-v957.webp", "assets/environments/frontier-gate-violet-v957.webp", "assets/environments/frontier-rock-a-violet-v957.webp", "assets/environments/frontier-rock-b-violet-v957.webp", "assets/environments/frontier-rock-c-violet-v957.webp"],
    gold: ["assets/environments/frontier-outpost-gold-v957.webp", "assets/environments/frontier-station-gold-v957.webp", "assets/environments/frontier-gate-gold-v957.webp", "assets/environments/frontier-rock-a-gold-v957.webp", "assets/environments/frontier-rock-b-gold-v957.webp", "assets/environments/frontier-rock-c-gold-v957.webp"]
};
// Midground objects: sprite index, normalized x/y, width (world units), opacity, phase.
const regionStyles = [
    { tint:'cyan', glow:'#30cce9', structures:[[0,.15,.24,84,.78,0],[1,.84,.15,142,.83,1.6]], rocks:9 },
    { tint:'cyan', glow:'#4affef', structures:[[2,.85,.15,110,.84,1],[1,.19,.15,91,.60,3]], rocks:10 },
    { tint:'gold', glow:'#d9ac64', structures:[[2,.18,.18,136,.78,2],[1,.84,.19,151,.77,5],[0,.56,.09,55,.44,1]], rocks:7 },
    { tint:'violet', glow:'#b758ff', structures:[[2,.83,.16,147,.83,2],[1,.10,.23,102,.65,1]], rocks:12 },
    { tint:'gold', glow:'#f0a34e', structures:[[0,.15,.13,96,.65,2]], rocks:7 },
    { tint:'cyan', glow:'#77fff0', structures:[[2,.50,.11,139,.70,2],[1,.12,.24,98,.80,3],[1,.88,.19,126,.80,5]], rocks:8 }
];
export const ENVIRONMENT_ASSET_URLS = [...farUrls, ...Object.values(layerUrls).flat()];
export const regionForSector = sector => Math.min(5, Math.max(0, Math.floor(sector / 10)));
export const REGION_TRANSITION_SECONDS = 2.6;
// Snapshot the current mixture on retargeting; a second transition cannot jump or blank.
export function environmentBlend(state, target, dt, duration = REGION_TRANSITION_SECONDS) {
    if (!state) return {target, elapsed:duration, from:{[target]:1}, weights:{[target]:1}};
    if (state.target !== target) state = {target, elapsed:0, from:{...state.weights}, weights:{...state.weights}};
    const elapsed = Math.min(duration, state.elapsed + Math.max(0, dt));
    const t = duration <= 0 ? 1 : clamp(elapsed / duration);
    const p = t*t*(3-2*t);
    const weights = {};
    if (p < 1) for (const [r,w] of Object.entries(state.from)) if (w > 0) weights[r] = w*(1-p);
    weights[target] = (weights[target] || 0) + p;
    return {...state, elapsed, weights};
}
// Convert normalized weights into sequential source-over alpha for opaque layer composites.
export function environmentCompositeWeights(weights) {
    let cumulative = 0;
    return Object.entries(weights).filter(([,w])=>w>0).map(([region,w])=>{
        cumulative += w;
        return {region:+region, alpha:w/cumulative};
    });
}
export const environmentQuality = quality => quality === 'calm' ? {rocks:0, stars:0, glows:0, motion:0} : quality === 'low' ? {rocks:.5, stars:12, glows:1, motion:1} : {rocks:1, stars:28, glows:2, motion:1};
const images = new Map();
function requestEnvironmentImage(url) {
    if (!images.has(url)) {
        const img = new Image();
        img.decoding = 'async';
        const entry = {img, settled:false};
        img.onload = img.onerror = () => entry.settled = true;
        img.src = url;
        images.set(url,entry);
    }
    return images.get(url);
}
const readyEnvironmentImage = entry => entry?.img.complete && entry.img.naturalWidth > 0;
function loadRegion(r) {
    const entries = [requestEnvironmentImage(farUrls[r]), ...layerUrls[regionStyles[r].tint].map(requestEnvironmentImage)];
    return entries.every(e=>e.settled || e.img.complete);
}
function sprite(c, entry, x,y,width,alpha,angle=0) {
    if (!readyEnvironmentImage(entry)) return;
    const h = width * entry.img.naturalHeight / entry.img.naturalWidth;
    c.save(); c.translate(x,y); c.rotate(angle); c.globalAlpha = alpha;
    c.drawImage(entry.img,-width/2,-h/2,width,h); c.restore();
}
let landscapeBlend = null, environmentClock = 0, environmentFrame = null, namedRegion = -1;
let environmentLayerCanvas = null;
function renderRegion(c,r,time,quality) {
    const style = regionStyles[r], q = environmentQuality(quality), t = time;
    const far = requestEnvironmentImage(farUrls[r]);
    const atlas = layerUrls[style.tint].map(requestEnvironmentImage);
    c.save(); c.setTransform(2,0,0,2,0,0); c.globalAlpha=1;
    c.fillStyle='#040914';c.fillRect(0,0,W,H);
    // Distant layer: slight overscan keeps the canvas covered while the sky moves.
    if (readyEnvironmentImage(far)) {
        const px = Math.sin(t*.035)*4, py = Math.cos(t*.026)*2;
        c.drawImage(far.img,-9+px,-6+py,W+18,H+12);
    }
    // Midground: slow independent movement and larger structures around the margins.
    for (const [index,x,y,w,alpha,phase] of style.structures) {
        sprite(c,atlas[index],x*W+Math.sin(t*.09+phase)*9,y*H+Math.cos(t*.07+phase)*3,w,alpha);
    }
    // A few larger rocks remain at the edges even in Calm; they never enter the central lane.
    for (let j=0;j<3;j++) {
        const edgeX=[.035,.94,.77][j]*W, edgeY=[.79,.72,.96][j]*H;
        sprite(c,atlas[3+(j+r)%3],edgeX+Math.sin(t*.12+j)*6,edgeY+Math.cos(t*.09+j)*5,36+12*rnd(r*13+j),.68, .25*j+Math.sin(t*.03+j)*.15);
    }
    // Foreground depth layer: sparse, faster drifting silhouettes, constrained to top/bottom lanes.
    for(let j=0;j<Math.ceil(style.rocks*q.rocks);j++) {
        const seed=r*101+j*17, speed=.8+rnd(seed+1)*1.5;
        const x=((rnd(seed+2)*(W+72)-t*speed)%(W+72)+W+72)%(W+72)-36;
        const y=(j%3===0? .045+rnd(seed+5)*.095 : .86+rnd(seed+5)*.11)*H;
        const size=8+rnd(seed+3)*18;
        const edge=clamp((x+size)/size)*clamp((W+size-x)/size);
        sprite(c,atlas[3+j%3],x,y+Math.sin(t*.18+j)*2,size,.57*edge, t*(.025+rnd(seed+4)*.035)+j);
    }
    // Atmospheric energy and dust: bounded draw count, no per-frame texture generation.
    for(let j=0;j<q.glows;j++) {
        c.globalAlpha=.12+.08*Math.sin(t*.8+j*2+r);
        glow(c,(j===0?.14:.84)*W,(j===0?.87:.12)*H,50+j*18,style.glow+'55');
    }
    for(let j=0;j<q.stars;j++) {
        const seed=j*19+r*131;
        const x=((rnd(seed+8)*W-t*(.15+rnd(seed+7)*.5))%W+W)%W;
        const y=rnd(seed+9)*H;
        c.globalAlpha=(.12+rnd(seed+10)*.24)*(.8+.2*Math.sin(t*.6+j));
        c.fillStyle=j%5===0?style.glow:'#dbf2ff';
        c.fillRect(x,y,.4+rnd(seed+11)*.8,.4+rnd(seed+11)*.8);
    }
    c.restore();
}
// Keep previous scene visible until the requested assets are loaded or have failed.
// The composition is independent of the battle camera and of mission resets.
export function background(i, bc, frameMs, quality) {
    const r = regionForSector(i);
    const dt = environmentFrame === null ? 0 : clamp((frameMs-environmentFrame)/1000,0,.10);
    environmentFrame = frameMs;
    if (quality !== 'calm') environmentClock += dt;
    const loaded = loadRegion(r);
    if (!landscapeBlend || loaded) landscapeBlend=environmentBlend(landscapeBlend,r,dt);
    else landscapeBlend=environmentBlend(landscapeBlend,landscapeBlend.target,dt);
    // Only the active region and its neighbors are prefetched; shared sprites are reused.
    if (loaded) for (const neighbor of [r-1,r+1]) if(neighbor>=0&&neighbor<REGION_NAMES.length) loadRegion(neighbor);
    if (namedRegion!==r) { namedRegion=r; $('environmentName').textContent='ENVIRONMENT · '+REGION_NAMES[r]; }
    const layers=environmentCompositeWeights(landscapeBlend.weights);
    if(layers.length===1) renderRegion(bc,layers[0].region,environmentClock,quality);
    else {
        if(!environmentLayerCanvas) {environmentLayerCanvas=document.createElement('canvas');environmentLayerCanvas.width=W*2;environmentLayerCanvas.height=H*2;}
        const lc=environmentLayerCanvas.getContext('2d');
        bc.save();bc.setTransform(2,0,0,2,0,0);
        for(const layer of layers) {
            renderRegion(lc,layer.region,environmentClock,quality);
            bc.globalAlpha=layer.alpha;bc.drawImage(environmentLayerCanvas,0,0,W,H);
        }
        bc.restore();
    }
    return r;
}
