// Localized energy fields. Events describe real absorbed damage; rendering never changes stats.
import { T, clamp, mix, rnd } from './math.js?v=9.5.8';
import { glow, line, poly } from './primitives.js?v=9.5.8';

export const SHIELD_HIT_MS = 480;
export const SHIELD_BREAK_MS = 780;
export const SHIELD_RESTORE_MS = 650;
const SHIELD_BAR_MS = 240;
const hullRadii = {fighter:[28,18],flagship:[38,24],frigate:[39,24],dread:[48,20]};
const shieldPalette = (a, region) => a.id[0] === 'A' ? '#54f5ef' : region === 3 ? '#bd83ff' : '#ff829b';
const easeShield = q => 1-(1-q)**3;
export function shieldRadii(a) {
    const [x,y] = hullRadii[a.type] || hullRadii.fighter;
    return [x*(a.k||1),y*(a.k||1)];
}
// In ellipse coordinates the impact lies on the incoming ray, even on a rotated hull.
export function shieldAngle(a, source) {
    if (!source || Math.hypot(source.x-a.x,source.y-a.y)<.001) return 0;
    const direction = Math.atan2(source.y-a.y,source.x-a.x)-(a.angle||0);
    const [rx,ry] = shieldRadii(a);
    return Math.atan2(Math.sin(direction)/ry,Math.cos(direction)/rx);
}
export function shieldVisualState(a, events, wall) {
    const actual=clamp(a.shield/Math.max(1e-9,a.maxShield));
    let latest=null;
    for (const e of events) {
        if (e.b!==a.id || e.at>wall || !Number.isFinite(e.shieldBefore) || !Number.isFinite(e.shieldAfter)) continue;
        if (e.kind!=='shieldRestore' && !(e.kind==='impact' && e.shieldDamage>0)) continue;
        if (!latest || e.at>=latest.at) latest=e;
    }
    if (!latest || wall-latest.at>=SHIELD_BAR_MS || a.hp<=0) return actual;
    // A newer state must not be overwritten by an older animation (e.g. restored shields).
    if (Math.abs(latest.shieldAfter-a.shield)>1e-8) return actual;
    const from=clamp(latest.shieldBefore/Math.max(1e-9,a.maxShield));
    return mix(from,actual,easeShield(clamp((wall-latest.at)/SHIELD_BAR_MS)));
}
function shieldPath(ctx, rx, ry, start=0, end=T, scale=1) {
    ctx.beginPath();ctx.ellipse(0,0,rx*scale,ry*scale,0,start,end);ctx.stroke();
}
function shieldPoint(rx,ry,angle,scale=1) {
    return [rx*Math.cos(angle)*scale,ry*Math.sin(angle)*scale];
}
function shieldFrame(ctx,a) {
    ctx.translate(a.x,a.y);ctx.rotate(a.angle||0);
    ctx.lineCap='round';ctx.globalCompositeOperation='lighter';
}
// Only weakened or actively reinforced shields have an ambient field. Healthy shields
// remain nearly invisible until hit, so large fleets don't become wireframe clutter.
export function shieldField(ctx,a,wall,reinforced,quality='high',region=-1) {
    if (!(a.shield>0) || a.hp<=0) return;
    const fraction=clamp(a.shield/a.maxShield), [rx,ry]=shieldRadii(a), col=shieldPalette(a,region);
    if (!reinforced && fraction>.25) return;
    if (quality==='calm' && !reinforced) return;
    ctx.save();shieldFrame(ctx,a);
    const pulse=.72+.28*Math.sin(wall*.012+(Number(a.id.slice(1))||0)*1.6);
    ctx.globalAlpha=reinforced?.36:.18*pulse;
    ctx.strokeStyle=col+'99';ctx.lineWidth=reinforced?1.25:.65;
    shieldPath(ctx,rx,ry,0,T);
    if (reinforced && quality==='high') {
        ctx.globalAlpha=.14;ctx.strokeStyle=col;ctx.lineWidth=3;shieldPath(ctx,rx,ry,0,T);
    }
    ctx.restore();
}
// Cache incident direction per event so moving attackers cannot drag a ripple around.
const shieldIncidence = new WeakMap();
function shieldIncident(a,e,source,breakSource) {
    let result=shieldIncidence.get(e);
    if (!result) {
        result={hit:shieldAngle(a,source),broken:shieldAngle(a,breakSource||source)};
        shieldIncidence.set(e,result);
    }
    return result;
}
export function shieldImpact(ctx,a,e,elapsed,quality='high',region=-1,source=null,breakSource=null) {
    if (!e.shield || e.kind!=='impact' || !Number.isFinite(elapsed) || elapsed<0 || elapsed>=SHIELD_BREAK_MS) return;
    // Old in-progress saves still show a regular ripple; no fabricated break events.
    const isBreak=e.shieldBroken===true;
    if (!isBreak && elapsed>=SHIELD_HIT_MS) return;
    const splash=e.shieldSplash??e.splash, high=quality==='high', calm=quality==='calm';
    const [rx,ry]=shieldRadii(a),col=shieldPalette(a,region),angles=shieldIncident(a,e,source,breakSource);
    const remaining=Number.isFinite(e.shieldAfter)?clamp(e.shieldAfter/a.maxShield):clamp(a.shield/a.maxShield);
    const absorbed=Number.isFinite(e.shieldDamage)?clamp(e.shieldDamage/a.maxShield):.15;
    const intensity=(splash?.36:1)*(.62+.38*Math.sqrt(absorbed));
    ctx.save();shieldFrame(ctx,a);
    const q=elapsed/SHIELD_HIT_MS;
    if(q<1 && !(isBreak && elapsed>170)) {
        // Two expanding arcs wrap around the shell from the impact point.
        const fade=(1-q)**1.4, extent=.11+easeShield(q)*(splash?.65:1.85);
        const center=angles.hit, [x,y]=shieldPoint(rx,ry,center);
        ctx.globalAlpha=fade*intensity;
        if(!calm&&!splash) {
            ctx.strokeStyle=col+'38';ctx.lineWidth=4.2;shieldPath(ctx,rx,ry,center-extent,center+extent);
        }
        ctx.strokeStyle=col;ctx.lineWidth=1.5;shieldPath(ctx,rx,ry,center-extent,center+extent);
        ctx.strokeStyle='#edffff';ctx.lineWidth=.75;
        if(!calm) {
            shieldPath(ctx,rx,ry,center-extent,center-extent*.65);
            shieldPath(ctx,rx,ry,center+extent*.65,center+extent);
        }
        if(high&&!splash) {
            // Small faceted energy cells appear only near the strike, then dissolve.
            ctx.strokeStyle=col+'99';ctx.lineWidth=.55;
            for(let j=-2;j<=2;j++) {
                const an=center+j*.17, p=shieldPoint(rx,ry,an,.87), d=2.1+q*1.5;
                ctx.beginPath();for(let i=0;i<6;i++) {
                    const xx=p[0]+Math.cos(i*T/6)*d,yy=p[1]+Math.sin(i*T/6)*d;
                    if(i===0)ctx.moveTo(xx,yy);else ctx.lineTo(xx,yy);
                }ctx.closePath();ctx.stroke();
            }
            ctx.globalAlpha=fade*intensity*.55;ctx.strokeStyle=col;ctx.lineWidth=.65;
            const trailing=Math.max(.08,extent-.38);shieldPath(ctx,rx,ry,center-trailing,center+trailing,.96);
        }
        ctx.globalAlpha=fade*intensity;
        glow(ctx,x,y,(splash?4:8)*(a.k||1)+q*3,col+'b0');
        if(q<.32&&!splash) glow(ctx,x,y,Math.max(1,3.4*(a.k||1)*(1-q)), '#f2ffffdd');
        // Low-energy shields briefly sputter instead of maintaining a solid ring.
        if(remaining<.25&&!isBreak&&!calm) {
            ctx.globalAlpha=fade*.25;ctx.strokeStyle=col;ctx.lineWidth=.7;
            shieldPath(ctx,rx,ry,center+1.9,center+2.2);shieldPath(ctx,rx,ry,center-2.2,center-1.9);
        }
    }
    if(isBreak) {
        const p=clamp(elapsed/SHIELD_BREAK_MS), fade=(1-p)**1.6, center=angles.broken;
        // Brief white discharge then separated energy fragments expanding into vacuum.
        const scale=1+.43*easeShield(p);
        ctx.globalAlpha=fade*(calm?.7:1);
        if(p<.20) {
            ctx.strokeStyle=col+'66';ctx.lineWidth=4;shieldPath(ctx,rx,ry,0,T,scale);
            ctx.strokeStyle='#edffff';ctx.lineWidth=1.4;shieldPath(ctx,rx,ry,0,T,scale);
            const pt=shieldPoint(rx,ry,center);glow(ctx,...pt,9*(a.k||1)+2,col+'dd');
        }
        const fragments=high?12:calm?5:8;
        for(let i=0;i<fragments;i++) {
            const seed=e.at%10000+i*31.71, an=center+i*T/fragments+(rnd(seed)-.5)*.13;
            const spread=(.16+.32*rnd(seed+8))*p, r=scale+spread;
            const length=(.2+.21*rnd(seed+1))*(1-p*.65);
            ctx.strokeStyle=i%3===0?'#d9ffff':col;ctx.lineWidth=i%3===0?1.2:.8;
            shieldPath(ctx,rx,ry,an-length/2,an+length/2,r);
            if(high) {
                const [x,y]=shieldPoint(rx,ry,an,r+.07), [xx,yy]=shieldPoint(rx,ry,an+.045,r+.10);
                poly(ctx,[[x,y],[xx,yy],[x+1.1,y-1.3]],col);
            }
        }
    }
    ctx.restore();
}
export function shieldRecharge(ctx,a,e,elapsed,quality='high',region=-1) {
    if(e.kind!=='shieldRestore'||a.hp<=0||a.shield<=0||!Number.isFinite(elapsed)||elapsed<0||elapsed>=SHIELD_RESTORE_MS) return;
    const q=elapsed/SHIELD_RESTORE_MS,[rx,ry]=shieldRadii(a),col=shieldPalette(a,region);
    ctx.save();shieldFrame(ctx,a);
    ctx.globalAlpha=(1-q)*.85;ctx.strokeStyle=col;ctx.lineWidth=1.25;
    const extent=easeShield(q)*Math.PI;
    shieldPath(ctx,rx,ry,-extent,extent,.78+.22*q);
    if(quality!=='calm') {
        ctx.globalAlpha=(1-q)*.35;ctx.lineWidth=3;shieldPath(ctx,rx,ry,-extent,extent,.78+.22*q);
        ctx.globalAlpha=(1-q)*.65;ctx.strokeStyle='#dfffff';ctx.lineWidth=.7;
        shieldPath(ctx,rx,ry,extent-.18,extent+.05,.78+.22*q);
        shieldPath(ctx,rx,ry,-extent-.05,-extent+.18,.78+.22*q);
    }
    ctx.restore();
}
