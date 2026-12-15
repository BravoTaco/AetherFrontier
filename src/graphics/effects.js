// Visual-only weapons. No projectile or damage timing is changed by this module.
import { T, clamp, mix, rnd } from './math.js?v=9.5.4';
import { line, glow, poly } from './primitives.js?v=9.5.4';

// Coordinates of the fixed weapon barrels in the HD hull art (before ship scaling).
const hardpoints = {
    fighter: [[13,-5.7],[13,5.7]],
    flagship: [[7.4,-10],[7.4,10]],
    frigate: [[4.2,-10],[4.2,10]],
    dread: [[27,-8.5],[27,8.5]]
};
export function weaponStyle(a,e) {
    if (e.kind === 'barrage') return 'barrage';
    if (a.type === 'dread') return e.shield ? 'ion' : 'reactor';
    if (a.type === 'frigate') return e.shield ? 'plasma' : 'missile';
    return a.type === 'flagship' ? 'railgun' : 'pulse';
}
export function weaponColor(a,style,region) {
    if (style === 'barrage') return '#ffd183';
    if (a.id[0] === 'E') return region === 3 ? '#d589ff' : '#ff627c';
    return style === 'ion' ? '#82bfff' : '#64ffed';
}
export function muzzlePoints(a) {
    const angle=a.angle||0, k=a.k||1, c=Math.cos(angle), s=Math.sin(angle);
    return (hardpoints[a.type]||hardpoints.fighter).map(([x,y])=>({x:a.x+(x*c-y*s)*k,y:a.y+(x*s+y*c)*k}));
}
// Remember the launch position for moving projectiles, not for continuous beams.
// Weak keys allow old shots to be collected when the combat event list expires.
const launchOrigins = new WeakMap();
function shotOrigins(a,e,beam) {
    if (beam) return muzzlePoints(a);
    let origin=launchOrigins.get(e);
    if (!origin) { origin=muzzlePoints(a); launchOrigins.set(e,origin); }
    return origin;
}
function pathPoint(origin,b,p,arc=0) {
    const dx=b.x-origin.x, dy=b.y-origin.y, length=Math.hypot(dx,dy)||1;
    const offset=Math.sin(p*Math.PI)*arc;
    return {x:mix(origin.x,b.x,p)-dy/length*offset,y:mix(origin.y,b.y,p)+dx/length*offset};
}
function trace(ctx,points,color,width) {
    ctx.strokeStyle=color; ctx.lineWidth=width; ctx.beginPath();
    points.forEach((v,i)=>i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y));ctx.stroke();
}
function muzzle(ctx,o,b,q,color,scale,quality) {
    if (q>.24) return;
    const fade=1-q/.24, angle=Math.atan2(b.y-o.y,b.x-o.x);
    ctx.save();ctx.globalAlpha*=fade;
    glow(ctx,o.x,o.y,7*scale,color+'bb');
    if(quality==='high') {
        ctx.translate(o.x,o.y);ctx.rotate(angle);
        poly(ctx,[[0,-2*scale],[10*scale,0],[0,2*scale],[-2*scale,0]],'#eaffff');
    }
    ctx.restore();
}
function pulse(ctx,o,b,q,color,quality,rail=false) {
    const dx=b.x-o.x,dy=b.y-o.y,L=Math.hypot(dx,dy)||1;
    const length=rail?43:17;
    const head=pathPoint(o,b,q),tail=pathPoint(o,b,Math.max(0,q-length/L));
    if(quality==='high') {
        const far=pathPoint(o,b,Math.max(0,q-(rail?95:28)/L));
        const wake=ctx.createLinearGradient(far.x,far.y,head.x+.001,head.y);
        wake.addColorStop(0,color+'00');wake.addColorStop(1,color+'66');
        line(ctx,far.x,far.y,head.x,head.y,wake,rail?2:1.8);
        glow(ctx,head.x,head.y,rail?6:4.5,color+'aa');
    }
    if(quality!=='calm') line(ctx,tail.x,tail.y,head.x,head.y,color+'44',rail?7:4.4);
    line(ctx,tail.x,tail.y,head.x,head.y,color,rail?2.6:1.7);
    line(ctx,mix(tail.x,head.x,.35),mix(tail.y,head.y,.35),head.x,head.y,'#efffff',rail?1.15:.75);
}
function plasma(ctx,o,b,q,color,quality) {
    const h=pathPoint(o,b,q),t=pathPoint(o,b,Math.max(0,q-.16));
    if(quality!=='calm') {
        const g=ctx.createLinearGradient(t.x,t.y,h.x+.001,h.y);g.addColorStop(0,color+'00');g.addColorStop(1,color+'bb');
        line(ctx,t.x,t.y,h.x,h.y,g,5);
        glow(ctx,h.x,h.y,11,color+'99');
    }
    glow(ctx,h.x,h.y,5.5,color);
    ctx.fillStyle='#eaffff';ctx.beginPath();ctx.arc(h.x,h.y,1.9,0,T);ctx.fill();
    if(quality==='high') {
        ctx.strokeStyle=color+'bb';ctx.lineWidth=.6;ctx.beginPath();
        ctx.ellipse(h.x,h.y,5.7,2.7,q*9,0,T);ctx.stroke();
    }
}
function missile(ctx,o,b,q,color,quality,arc) {
    const h=pathPoint(o,b,q,arc),back=pathPoint(o,b,Math.max(0,q-.018),arc);
    const angle=Math.atan2(h.y-back.y,h.x-back.x);
    const count=quality==='high'?12:quality==='low'?6:3;
    // Exhaust particles follow the actual curved flight path, not the target's centerline.
    for(let j=count;j>0;j--) {
        const t=q-j*.017;if(t<0)continue;
        const pt=pathPoint(o,b,t,arc),fade=1-j/(count+1);
        if(quality==='high') glow(ctx,pt.x,pt.y,1.6+j*.25,'#9ca9b744');
        if(j<5) glow(ctx,pt.x,pt.y,2.5*fade,color+'aa');
    }
    ctx.save();ctx.translate(h.x,h.y);ctx.rotate(angle);
    poly(ctx,[[-3,-1.25],[1.3,-1.1],[3,0],[1.3,1.1],[-3,1.25]],'#ccd7df','#526575');
    line(ctx,-3,0,-8,0,'#ffd08a',1.9);
    line(ctx,-3,0,-5,0,'#fff7dd',.8);
    ctx.restore();
}
function beam(ctx,o,b,q,color,quality,style,seed) {
    // A leading edge travels to the target at the same instant damage resolves.
    const h=pathPoint(o,b,q),dx=h.x-o.x,dy=h.y-o.y,L=Math.hypot(dx,dy)||1;
    const points=[o];const ion=style==='ion';
    const count=ion&&quality!=='calm'?9:1;
    for(let j=1;j<count;j++) {
        const u=j/count,amp=Math.sin(u*Math.PI)*Math.sin(j*7+q*32+seed)*2.7;
        points.push({x:mix(o.x,h.x,u)-dy/L*amp,y:mix(o.y,h.y,u)+dx/L*amp});
    }
    points.push(h);
    const w=style==='barrage'?3.3:style==='ion'?2.4:3.6;
    if(quality==='high') {
        trace(ctx,points,color+'1c',w*5);
        // Filaments dance around the primary beam without changing its endpoint.
        const strands=[o];for(let j=1;j<8;j++) {
            const u=j/8,amp=Math.sin(u*Math.PI)*Math.sin(u*21+q*26+seed)*3.6;
            strands.push({x:mix(o.x,h.x,u)-dy/L*amp,y:mix(o.y,h.y,u)+dx/L*amp});
        }strands.push(h);trace(ctx,strands,color+'88',.75);
    }
    if(quality!=='calm')trace(ctx,points,color+'66',w*2.5);
    trace(ctx,points,color,w);trace(ctx,points,'#efffff',w*.37);
    if(quality!=='calm')glow(ctx,h.x,h.y,w*2.9,color+'88');
}
export function weapon(ctx,a,b,e,q,quality='high',region=-1) {
    if(!Number.isFinite(q)||q<0||q>=1)return;
    const style=weaponStyle(a,e),color=weaponColor(a,style,region);
    const isBeam=['ion','reactor','barrage'].includes(style);
    const origins=shotOrigins(a,e,isBeam);
    ctx.save();ctx.lineCap='round';ctx.globalAlpha=1;
    // Additive light only, avoiding expensive per-particle blur filters.
    ctx.globalCompositeOperation='lighter';
    const seed=(e.at||0)%10000;
    const selected=style==='barrage'?[origins[0]]:style==='railgun'||isBeam?[origins[(Math.floor(seed/500))%2]]:origins;
    for(let j=0;j<selected.length;j++) {
        const o=selected[j];
        if(style==='missile') { ctx.globalCompositeOperation='source-over'; missile(ctx,o,b,q,color,quality,(j===0?-1:1)*22);ctx.globalCompositeOperation='lighter'; }
        else if(style==='plasma') plasma(ctx,o,b,q,color,quality);
        else if(isBeam) beam(ctx,o,b,q,color,quality,style,seed);
        else pulse(ctx,o,b,q,color,quality,style==='railgun');
        muzzle(ctx,o,b,q,color,style==='pulse'?.75:1.15,quality);
    }
    ctx.restore();
}
// Hit visuals are driven solely by real damage events. Splash hits are intentionally subtle.
export function weaponImpact(ctx,b,e,elapsed,quality='high',a=null) {
    const duration=e.splash?240:420,q=elapsed/duration;
    if(!Number.isFinite(q)||q<0||q>=1)return;
    const col=e.shield?'#83dfff':'#ffb777',size=e.splash?5:e.crit?18:12;
    const angle=a?Math.atan2(a.y-b.y,a.x-b.x):0;
    const radius=e.splash?0:Math.min(6,(b.k||1)*5);
    const x=b.x+Math.cos(angle)*radius,y=b.y+Math.sin(angle)*radius;
    ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=(1-q)*(e.splash?.45:1);
    glow(ctx,x,y,size*(.65+q*.65),col+'cc');
    if(!e.splash) {
        if(q<.24) glow(ctx,x,y,size*.32,'#ffffe7');
        if(e.shield && quality!=='calm') {
            const r=size*(.35+q*.75);ctx.strokeStyle=col+'bb';ctx.lineWidth=1;ctx.beginPath();ctx.arc(x,y,r,angle-1.1,angle+1.1);ctx.stroke();
        }
        const n=quality==='high'?(e.shield?5:9):quality==='low'?3:0;
        for(let j=0;j<n;j++) {
            const dir=angle+(rnd(j+e.at)-.5)*Math.PI*1.7;
            const r=q*(5+rnd(j+42+e.at)*22),px=x+Math.cos(dir)*r,py=y+Math.sin(dir)*r;
            const length=(1-q)*(2+rnd(j+19)*5);
            line(ctx,px,py,px+Math.cos(dir)*length,py+Math.sin(dir)*length,col,.8);
        }
    }
    ctx.restore();
}
