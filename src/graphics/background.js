// High-resolution, locally hosted environment textures; cached per sector.
import { W, H, rnd } from './math.js?v=9.5.1';
import { $ } from '../dom.js?v=9.5.1';
const environmentNames = ['Outer asteroid fields', 'Turquoise nebula', 'Abandoned orbital stations', 'Crimson corruption zone', 'Black hole frontier', 'Ancient alien territory'];
const environmentUrls = ["assets/environments/sector-0.webp", "assets/environments/sector-1.webp", "assets/environments/sector-2.webp", "assets/environments/sector-3.webp", "assets/environments/sector-4.webp", "assets/environments/sector-5.webp"];
const environmentImages = environmentUrls.map(url => { const img = new Image(); img.src = url; return img; });
let lastPaint = -1;
export function background(i, region, bc) {
    const r = Math.min(5, Math.max(0, Math.floor(i / 10)));
    const img = environmentImages[r];
    const ready = img.complete && img.naturalWidth > 0;
    if (r === region && lastPaint === (ready ? r : -1)) return r;
    $('environmentName').textContent = 'ENVIRONMENT · ' + environmentNames[r];
    bc.setTransform(2, 0, 0, 2, 0, 0);
    bc.fillStyle = '#040914'; bc.fillRect(0, 0, W, H);
    if (ready) bc.drawImage(img, 0, 0, W, H);
    lastPaint = ready ? r : -1;
    return r;
}
export const stars = Array.from({ length: 50 }, (_, i) => [rnd(i + 3) * W, rnd(i + 301) * H, rnd(i + 703)]);
