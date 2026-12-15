// Visual-only destruction. One shared transparent flipbook; bounded draw work per wreck.
import { T, clamp, rnd } from './math.js?v=9.5.5';
import { glow, line, poly } from './primitives.js?v=9.5.5';

export const EXPLOSION_ATLAS = "assets/effects/explosion-v953.webp";
export const EXPLOSION_FRAME = 192;
export const EXPLOSION_COLUMNS = 6;
export const EXPLOSION_FRAMES = 24;
const explosionProfiles = {
    fighter:  { duration: 860,  diameter: 83,  debris: 9,  sparks: 12, bursts: [[0, 0, 0, 1]] },
    frigate:  { duration: 1220, diameter: 105, debris: 15, sparks: 20, bursts: [[0, 0, 0, 1], [.19, -.27, .08, .62]] },
    flagship: { duration: 1360, diameter: 98,  debris: 17, sparks: 22, bursts: [[0, 0, 0, 1], [.20, -.28, -.10, .63], [.34, .23, .09, .48]] },
    dread:    { duration: 1480, diameter: 130, debris: 23, sparks: 28, bursts: [[0, 0, 0, 1], [.16, -.32, -.08, .72], [.32, .31, .10, .65]] }
};
let explosionImage;
export function preloadExplosion() {
    if (!explosionImage && typeof Image !== 'undefined') {
        explosionImage = new Image();
        explosionImage.src = EXPLOSION_ATLAS;
    }
    return explosionImage;
}
export function explosionProfile(type) { return explosionProfiles[type] || explosionProfiles.fighter; }
export function explosionFrame(progress) {
    return Math.min(EXPLOSION_FRAMES - 1, Math.floor(clamp(progress) * (EXPLOSION_FRAMES - 1)));
}
// Stable seed per ship death. No particles are added to the simulation or save file.
function wreckSeed(a) { return (a.dead || 0) % 100000 + [...a.id].reduce((v,c) => v * 31 + c.charCodeAt(0), 0); }
function drawFireball(ctx, x, y, size, progress, angle) {
    if (progress < 0 || progress >= 1) return;
    const img = explosionImage;
    if (img?.complete && img.naturalWidth > 0) {
        const frame = explosionFrame(progress);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.drawImage(img, frame % EXPLOSION_COLUMNS * EXPLOSION_FRAME,
            Math.floor(frame / EXPLOSION_COLUMNS) * EXPLOSION_FRAME,
            EXPLOSION_FRAME, EXPLOSION_FRAME, -size/2, -size/2, size, size);
        ctx.restore();
    } else {
        // Visible fallback during loading or if the texture fails to load.
        ctx.save();
        ctx.globalAlpha = 1-progress;
        glow(ctx, x, y, size*(.15+.28*progress), '#ff773cbb');
        glow(ctx, x, y, size*.14*(1-progress)+1, '#fff0bc');
        ctx.restore();
    }
}
export function destruction(ctx, a, elapsed, quality, region) {
    const p = explosionProfile(a.type);
    const q = elapsed / p.duration;
    if (!Number.isFinite(q) || q < 0 || q >= 1) return;
    const seed = wreckSeed(a), rand = j => rnd(seed + j * 67.7);
    const k = a.k || 1, diameter = p.diameter*k;
    const calm = quality === 'calm', high = quality === 'high';
    const energy = a.id[0] === 'A' ? '#61f9ef' : region === 3 ? '#ce8bff' : '#ff6c85';
    const angle = a.angle || 0;
    ctx.save();
    // Early reactor flash, with the faction's energy color and a white-hot center.
    if (q < .20) {
        const f = 1-q/.20;
        ctx.globalAlpha = f * (calm ? .45 : .85);
        ctx.globalCompositeOperation = 'lighter';
        glow(ctx, a.x, a.y, diameter*(.29+.35*q), energy+'88');
        glow(ctx, a.x, a.y, diameter*.19, '#fff5d7dd');
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
    }
    // Prebaked, textured fireballs, offset along the frozen hull heading.
    const bursts = calm ? p.bursts.slice(0, 1) : high ? p.bursts : p.bursts.slice(0, 2);
    for (const [delay, ox, oy, scale] of bursts) {
        const local = (q-delay)/(Math.min(.76, 1-delay));
        const x = a.x + diameter*(ox*Math.cos(angle)-oy*Math.sin(angle));
        const y = a.y + diameter*(ox*Math.sin(angle)+oy*Math.cos(angle));
        drawFireball(ctx,x,y,diameter*scale,local,angle + rand(80+delay)*T);
    }
    // In vacuum fragments coast outward instead of falling or forming a smoke plume.
    const count = calm ? 3 : high ? p.debris : Math.ceil(p.debris*.42);
    ctx.lineWidth = .45;
    for (let j=0; j<count; j++) {
        const dir = rand(j*5)*T, speed = .27 + rand(j*5+1)*.66;
        const travel = diameter*(.04+speed*q);
        const x = a.x + Math.cos(dir)*travel, y = a.y + Math.sin(dir)*travel;
        const length = Math.max(1.2, diameter*(.025+.043*rand(j*5+2)));
        ctx.globalAlpha = Math.min(1,q*15)*(1-q)**.8;
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(rand(j*5+3)*T + q*(rand(j*5+4)-.5)*9);
        poly(ctx, [[-length*.6,-length*.19],[length*.35,-length*.33],[length*.6,length*.05],[-length*.16,length*.36]], j%3===0?'#a9b6c0':'#3f515d', '#151f28');
        line(ctx,-length*.35,-length*.16,length*.28,-length*.24,q<.40?'#ffcc8a':'#d3dfe4',.65);
        if (q<.65 && j%3===0) {
            ctx.fillStyle = '#ff8f46'; ctx.fillRect(-length*.2,0,length*.35,.8);
        }
        ctx.restore();
    }
    if (!calm) {
        const sparks = high ? p.sparks : Math.ceil(p.sparks*.35);
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        for (let j=0; j<sparks; j++) {
            const delay = rand(150+j)*.23, t = (q-delay)/(1-delay);
            if (t<0 || t>=1) continue;
            const dir = rand(200+j)*T, speed = .45+rand(250+j)*.85;
            const dist = diameter*speed*t;
            const tail = diameter*(.035+rand(300+j)*.065)*(1-t);
            const x = a.x+Math.cos(dir)*dist, y = a.y+Math.sin(dir)*dist;
            const tx = x-Math.cos(dir)*tail, ty = y-Math.sin(dir)*tail;
            ctx.globalAlpha = (1-t)**1.35 * Math.min(1,t*18);
            line(ctx,tx,ty,x,y,j%5===0?energy:'#ff9b49',high?1.7:1);
            if (high) line(ctx,x-Math.cos(dir)*tail*.4,y-Math.sin(dir)*tail*.4,x,y,'#fff0c2',.7);
        }
    }
    ctx.restore();
}
