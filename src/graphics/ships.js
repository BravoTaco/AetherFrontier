// Textured raster sprites with animated engines, turrets and damage effects.
import { poly, glow, line } from './primitives.js?v=9.5.2';
import { SHIP_SPRITE_URLS } from './ship-assets.js?v=9.5.2';
const hulls = { flagship: [[30, 0], [12, -8], [-5, -11], [-24, -23], [-21, -7], [-31, -5], [-31, 5], [-21, 7], [-24, 23], [-5, 11], [12, 8]], fighter: [[23, 0], [4, -6], [-15, -18], [-12, -5], [-21, -3], [-21, 3], [-12, 5], [-15, 18], [4, 6]], frigate: [[33, 0], [22, -9], [3, -11], [-12, -19], [-26, -19], [-22, -9], [-32, -7], [-32, 7], [-22, 9], [-26, 19], [-12, 19], [3, 11], [22, 9]], dread: [[42, 0], [29, -13], [10, -16], [-10, -25], [-32, -22], [-30, -12], [-42, -9], [-42, 9], [-30, 12], [-32, 22], [-10, 25], [10, 16], [29, 13]] };
function fallbackShip(c, u, t, enemy = false, quality = "high", region = -1) {
    let k = u.type;
    let col = enemy ? (region === 3 ? '#ce7bff' : '#ff709d') : '#65ffe3';
    let tail = { fighter: -20, flagship: -30, frigate: -31, dread: -41 }[k];
    let large = k === 'dread' || k === 'frigate';
    c.save();
    c.translate(u.x, u.y);
    c.rotate(u.angle || 0);
    c.scale(u.k, u.k);
    for (let y of k === 'dread' ? [-11, 0, 11] : [-5, 5]) {
        let len = quality === 'calm' ? 13 : 20 + 8 * Math.sin(t * 15 + y + u.x);
        let g = c.createLinearGradient(tail - len, 0, tail + 4, 0);
        g.addColorStop(0, 'transparent');
        g.addColorStop(.55, col + '55');
        g.addColorStop(.83, col);
        g.addColorStop(1, '#fff');
        poly(c, [[tail + 4, y - 3], [tail - len, y], [tail + 4, y + 3]], g);
    }
    let g = c.createLinearGradient(0, -25, 0, 25);
    g.addColorStop(0, enemy ? '#d1a0b3' : '#d7e6ed');
    g.addColorStop(.35, enemy ? '#785061' : '#65879b');
    g.addColorStop(.52, '#1b293a');
    g.addColorStop(1, enemy ? '#a15c79' : '#8caaba');
    poly(c, hulls[k], g, enemy ? '#eb9eb8' : '#bfdce7');
    poly(c, [[k === 'dread' ? 37 : 20, 0], [7, -5], [tail + 4, -4], [tail + 4, 4], [7, 5]], '#142535', '#567083');
    for (let y of [-1, 1]) {
        let y1 = y * (large ? 12 : 8);
        poly(c, [[3, y1 * .55], [-10, y1], [tail + 9, y1], [tail + 12, y1 * .45]], enemy ? '#6e374e' : '#476779', '#22384a');
        for (let j = 0; j < (large ? 4 : 2); j++)
            line(c, tail + 9 + j * 6, y1 - 2, tail + 12 + j * 6, y1 + 1, '#b5cbd277', .7);
        line(c, tail + 6, y * 4, -5, y * 4, col, .9);
        if (large) {
            c.save();
            c.translate(-7, y * 10);
            c.rotate(u.turret || 0);
            c.fillStyle = '#233b4e';
            c.fillRect(-4, -3, 8, 6);
            c.fillStyle = '#d4bd8d';
            c.fillRect(0, -1.1, 10, 2.2);
            c.restore();
        }
    }
    poly(c, [[15, 0], [3, -3], [-6, 0], [3, 3]], col);
    glow(c, -6, 0, large ? 7 : 4, col + '88');
    if (u.hp !== undefined && u.hp / u.maxHp < .55) {
        let q = 1 - u.hp / u.maxHp;
        glow(c, -11, 6, 6 + q * 7, '#ff914a99');
        for (let j = 0; j < 5; j++) {
            let p = (t * .7 + j * .21) % 1;
            c.globalAlpha = (1 - p) * q;
            c.fillStyle = j % 2 ? '#a7a9b1' : '#ffca7b';
            c.fillRect(-11 - p * 24, 6 + Math.sin(j * 2 + t) * p * 7, 1.5 + p * 4, 1.5 + p * 3);
        }
        c.globalAlpha = 1;
    }
    c.restore();
}

// Keep the original procedural drawing as a fallback if an asset cannot load.
const spriteImages = new Map();
const spriteEngines = {
    fighter: [[-20,-4,2],[-20,4,2]],
    flagship: [[-31,-5,2.8],[-31,5,2.8]],
    frigate: [[-32,-5,3],[-32,5,3],[-27,-15,2.2],[-27,15,2.2]],
    dread: [[-42,-10,3.3],[-44,0,3.6],[-42,10,3.3],[-32,-20,2.3],[-32,20,2.3]]
};
export function preloadShipSprites() {
    return Promise.all(Object.entries(SHIP_SPRITE_URLS).flatMap(([faction, ships]) =>
        Object.entries(ships).map(([type, url]) => new Promise(resolve => {
            const image = new Image();
            const key = faction + ':' + type;
            image.onload = () => { spriteImages.set(key, image); resolve(true); };
            image.onerror = () => { console.warn('Ship sprite failed to load:', key, url); resolve(false); };
            image.src = url;
        }))));
}
export function ship(c, u, t, enemy = false, quality = 'high', region = -1) {
    const type = u.type;
    const faction = enemy ? (region === 3 ? 'corrupted' : 'hostile') : 'allied';
    const sprite = spriteImages.get(faction + ':' + type);
    if (!sprite) return fallbackShip(c, u, t, enemy, quality, region);
    const color = faction === 'allied' ? '#65ffe3' : faction === 'corrupted' ? '#d17aff' : '#ff557b';
    c.save();
    c.translate(u.x, u.y);
    c.rotate(u.angle || 0);
    c.scale(u.k, u.k);
    // Custom high-fidelity artwork includes its own exhaust and fixed weapon barrels.
    const interceptorArtwork = type === "fighter";
    const frigateArtwork = type === "frigate";
    const dreadArtwork = type === "dread";
    const flagshipArtwork = type === "flagship" && faction === "allied";
    const integratedArtwork = interceptorArtwork || frigateArtwork || dreadArtwork || flagshipArtwork;
    // Other ships use separately animated exhaust.
    for (const [x, y, radius] of (integratedArtwork ? [] : spriteEngines[type])) {
        const length = (quality === 'calm' ? 9 : 15 + 6 * Math.sin(t * 15 + y + u.x)) * (radius / 2.7);
        c.save(); c.translate(x, y); c.scale(1, radius / 2.7);
        const plume = c.createLinearGradient(-length * 1.65, 0, 1, 0);
        plume.addColorStop(0, 'transparent'); plume.addColorStop(.42, color + '22');
        plume.addColorStop(.75, color + 'aa'); plume.addColorStop(.95, '#f4ffff'); plume.addColorStop(1, '#ffffff');
        c.fillStyle = plume;
        c.beginPath(); c.moveTo(1,-1.65); c.bezierCurveTo(-length*.5,-2.9,-length*1.15,-.75,-length*1.65,0); c.bezierCurveTo(-length*1.15,.75,-length*.5,2.9,1,1.65); c.closePath(); c.fill();
        glow(c, -1, 0, 4.5, color + '77'); c.restore();
    }
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    if (interceptorArtwork) {
        // Preserve the 2:1 image ratio and center the solid hull, not the exhaust.
        // Hull runs roughly from x=228 to x=1697 in the original 1774px image.
        const width = 56.8;
        const height = width * sprite.naturalHeight / sprite.naturalWidth;
        c.drawImage(sprite, -30.8, -height / 2, width, height);
    } else if (frigateArtwork) {
        // Match the previous frigate hull footprint, excluding baked engine plumes.
        const width = 78.8;
        const height = width * sprite.naturalHeight / sprite.naturalWidth;
        c.drawImage(sprite, -42.6, -height / 2, width, height);
    } else if (dreadArtwork) {
        // Preserve the 3:1 artwork ratio and center the solid hull, not the baked exhaust.
        const width = 96;
        const height = width * sprite.naturalHeight / sprite.naturalWidth;
        c.drawImage(sprite, -51.1, -height / 2, width, height);
    } else if (flagshipArtwork) {
        // Match the previous flagship hull width and center the hull, not its exhaust.
        const width = 76;
        const height = width * sprite.naturalHeight / sprite.naturalWidth;
        c.drawImage(sprite, -41.2, -height / 2, width, height);
    } else {
        c.drawImage(sprite, -52, -32, 104, 64);
    }
    // Rotate weapon barrels independently of the ship hull, as before.
    if (!integratedArtwork && (type === 'dread' || type === 'frigate')) {
        for (const y of [-10, 10]) {
            c.save();
            c.translate(-7, y);
            c.rotate(u.turret || 0);
            poly(c, [[-2.8,-2.1],[3,-2.1],[4,0],[3,2.1],[-2.8,2.1]], '#263947', '#91a6b1');
            c.fillStyle = '#a9bbc0';
            c.fillRect(2, -1.5, 8, 1.1);
            c.fillRect(2, .4, 8, 1.1);
            c.fillStyle = color;
            c.fillRect(9.2, -1.5, .8, 3);
            c.restore();
        }
    }
    if (u.hp !== undefined && u.hp / u.maxHp < .55) {
        const q = 1 - u.hp / u.maxHp;
        glow(c, -11, 6, 6 + q * 7, '#ff914a99');
        for (let j = 0; j < 5; j++) {
            const p = (t * .7 + j * .21) % 1;
            c.globalAlpha = (1 - p) * q;
            c.fillStyle = j % 2 ? '#a7a9b1' : '#ffca7b';
            c.fillRect(-11 - p * 24, 6 + Math.sin(j * 2 + t) * p * 7, 1.5 + p * 4, 1.5 + p * 3);
        }
    }
    c.restore();
}
