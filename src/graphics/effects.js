// Projectiles, impact flashes and class-specific destruction.
import { W, H, T, clamp, mix, rnd } from './math.js?v=9.5.0';
import { line, glow, poly } from './primitives.js?v=9.5.0';
export function weapon(ctx, a, b, e, q) {
    let col = e.kind === 'barrage' ? '#ffd18a' : a.id[0] === 'A' ? '#65ffe3' : '#ff789f';
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    let L = Math.hypot(dx, dy) || 1;
    let x = a.flanking ? a.x + dx / L * 5 * a.k : a.x + dx / L * 16 * a.k;
    let y = a.flanking ? a.y + dy / L * 5 * a.k : a.y + dy / L * 16 * a.k;
    let p = clamp(q);
    let X = mix(x, b.x, p);
    let Y = mix(y, b.y, p);
    let style = e.kind === 'barrage' ? 5 : a.type === 'dread' ? (e.shield ? 4 : 5) : a.type === 'frigate' ? (e.shield ? 1 : 2) : a.type === 'flagship' ? 3 : 0;
    ctx.save();
    ctx.globalAlpha = 1 - q * .25;
    ctx.lineCap = 'round';
    if (style === 5 || style === 4) {
        let c = style === 4 ? '#81b9ff' : col;
        for (let [w, k] of [[12, c + '33'], [5, c + 'bb'], [1.6, '#fff']]) {
            ctx.strokeStyle = k;
            ctx.lineWidth = w;
            ctx.beginPath();
            ctx.moveTo(x, y);
            if (style === 4) {
                for (let j = 1; j < 10; j++)
                    ctx.lineTo(mix(x, X, j / 10), mix(y, Y, j / 10) + Math.sin(j * 9 + q * 35) * 5);
            }
            ctx.lineTo(X, Y);
            ctx.stroke();
        }
        glow(ctx, x, y, 13, c + 'aa');
    }
    else if (style === 2) {
        for (let j = -1; j <= 1; j++) {
            let arc = j * 24 + 12 * Math.sin(e.at * .01);
            ctx.strokeStyle = '#ffbd8077';
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let k = 5; k >= 0; k--) {
                let v = clamp(p - k * .045);
                let xx = mix(x, b.x, v);
                let yy = mix(y, b.y, v) + Math.sin(v * Math.PI) * arc;
                k === 5 ? ctx.moveTo(xx, yy) : ctx.lineTo(xx, yy);
            }
            ctx.stroke();
            glow(ctx, X, Y + Math.sin(p * Math.PI) * arc, 5, '#ffcf87');
        }
    }
    else if (style === 1) {
        glow(ctx, X, Y, 10, '#b47aff99');
        glow(ctx, X, Y, 4, '#f4d9ff');
    }
    else if (style === 3) {
        line(ctx, x, y, X, Y, col + '44', 4);
        line(ctx, X - dx / L * 27, Y - dy / L * 27, X, Y, '#e4f8ff', 2);
    }
    else {
        for (let j of [-2, 2]) {
            const x1=X-dy/L*j, y1=Y+dx/L*j;
            line(ctx,x1-dx/L*13,y1-dy/L*13,x1,y1,col+'55',4);
            line(ctx,x1-dx/L*10,y1-dy/L*10,x1,y1,col,1.6);
            line(ctx,x1-dx/L*4,y1-dy/L*4,x1,y1,'#ffffff',.7);
        }
    }
    ctx.restore();
}
export function destruction(ctx, a, q, quality) {
    if (q < 0 || q > 1)
        return;
    let size = a.type === 'dread' ? 1.8 : a.type === 'frigate' ? 1.25 : .75;
    ctx.save();
    ctx.globalAlpha = 1 - q;
    glow(ctx, a.x, a.y, (16 + q * 28) * size, '#ff8d5277');
    glow(ctx, a.x, a.y, Math.max(2, 14 * (1 - q)) * size, '#fff1bf');
    // Expanding turbulent fireball: separate hot cores and cooling debris, no wireframe rings.
    for (let j = 0; j < (quality === 'high' ? 14 : 6); j++) {
        const ang = rnd(j + 112) * T;
        const radius = (5 + rnd(j + 75) * 15) * q * size;
        const x = a.x + Math.cos(ang) * radius, y = a.y + Math.sin(ang) * radius;
        const extent = (5 + rnd(j + 20) * 9 + q*6)*size;
        glow(ctx,x,y,extent, q < .40 ? '#ffcf8ca0' : '#d44b2688');
        if (q < .55) glow(ctx,x,y,extent*.43,'#fff0c4aa');
    }
    for (let j = 0; j < (quality === 'high' ? 22 : 8); j++) {
        let ang = rnd(j + 9) * T;
        let r = q * (14 + rnd(j + 42) * 40) * size;
        ctx.save();
        ctx.translate(a.x + Math.cos(ang) * r, a.y + Math.sin(ang) * r);
        ctx.rotate(ang + q * 4);
        ctx.fillStyle = j % 3 ? '#ffb279' : '#b8bec9';
        ctx.fillRect(0, 0, j % 3 ? 2 : 5, 1.4);
        ctx.restore();
    }
    ctx.restore();
}
