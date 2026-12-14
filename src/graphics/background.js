// Sector environments and cached background artwork.
import { W, H, T, clamp, rnd } from './math.js';
import { glow, line } from './primitives.js';
import { $ } from '../dom.js';
const regions = [['Outer asteroid fields', '#123044', '#514039'], ['Turquoise nebula', '#075761', '#213c67'], ['Abandoned orbital stations', '#263345', '#786049'], ['Crimson corruption zone', '#5c1636', '#46136b'], ['Black hole frontier', '#603d25', '#302455'], ['Ancient alien territory', '#2c285f', '#175d62']];
export function background(i, region, bc) {
    let r = Math.min(5, Math.floor(i / 10));
    if (r === region)
        return region;
    region = r;
    $('environmentName').textContent = 'ENVIRONMENT · ' + regions[r][0];
    bc.setTransform(2, 0, 0, 2, 0, 0);
    let g = bc.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#030714');
    g.addColorStop(.55, regions[r][1]);
    g.addColorStop(1, '#090a1b');
    bc.fillStyle = g;
    bc.fillRect(0, 0, W, H);
    for (let j = 0; j < 30; j++)
        glow(bc, rnd(j + 100) * W, rnd(j + 50) * H, 40 + rnd(j + 8) * 80, regions[r][j % 2 + 1] + '33');
    if (r === 4) {
        bc.save();
        bc.translate(365, 90);
        bc.rotate(-.3);
        for (let j = 0; j < 8; j++) {
            bc.strokeStyle = j % 2 ? '#ffcc8b33' : '#ed8f5444';
            bc.lineWidth = 2;
            bc.beginPath();
            bc.ellipse(0, 0, 65 + j * 5, 15 + j * 2, 0, 0, T);
            bc.stroke();
        }
        bc.restore();
        glow(bc, 365, 90, 60, '#f4a15e77');
        bc.fillStyle = '#000';
        bc.beginPath();
        bc.arc(365, 90, 38, 0, T);
        bc.fill();
    }
    else if (r === 2 || r === 5) {
        bc.save();
        bc.translate(375, 66);
        bc.rotate(-.35);
        bc.strokeStyle = r === 5 ? '#5eebdd55' : '#b8a38b55';
        bc.lineWidth = 7;
        for (let j = 0; j < 2; j++) {
            bc.beginPath();
            bc.arc(0, 0, 28 + j * 23, .2 + j, 4.8 + j);
            bc.stroke();
        }
        for (let j = 0; j < 8; j++) {
            bc.rotate(T / 8);
            bc.fillStyle = '#263b4c';
            bc.fillRect(26, -6, 31, 12);
            bc.strokeRect(26, -6, 31, 12);
        }
        bc.restore();
    }
    else {
        let x = 390;
        let y = 66;
        g = bc.createRadialGradient(x - 20, y - 22, 4, x, y, 61);
        g.addColorStop(0, r === 3 ? '#b47b8b' : '#7ca3bd');
        g.addColorStop(.48, '#344b63');
        g.addColorStop(1, '#090f24');
        bc.fillStyle = g;
        bc.beginPath();
        bc.arc(x, y, 56, 0, T);
        bc.fill();
        bc.strokeStyle = '#adc4db44';
        bc.beginPath();
        bc.ellipse(x, y, 100, 20, -.35, 0, T);
        bc.stroke();
    }
    return region;
}
export const stars = Array.from({ length: 150 }, (_, i) => [rnd(i + 3) * W, rnd(i + 301) * H, rnd(i + 703)]);
