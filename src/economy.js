// Resource costs and production. No DOM or rendering dependencies.
import { s } from './state.js?v=9.6.1';
import { catalog } from './config.js?v=9.6.1';
export function costs(k, rank=s[k]) {
    const [limit,late] = { fighter:[12,1.065], frigate:[8,1.105] }[k] || [Infinity,1];
    const scale=catalog[k][3]**Math.min(limit,rank)*late**Math.max(0,rank-limit);
    return catalog[k].slice(0,3).map(n=>n?Math.ceil(n*scale):0);
}
export const can = c => s.ore + 1e-8 >= c[0] && s.aether + 1e-8 >= c[1] && s.credits + 1e-8 >= c[2];
export function batchQuote(priceAt, selection, limit = Infinity) {
    const max = selection === 'max';
    const count = max ? limit : Math.min(limit, Number(selection));
    let quantity = 0;
    let cost = [0, 0, 0];
    while (quantity < count) {
        const price = priceAt(quantity);
        const total = cost.map((amount, i) => amount + price[i]);
        if (max && (!total.every(Number.isFinite) || !can(total))) break;
        cost = total;
        quantity++;
    }
    return { quantity, cost, affordable: quantity > 0 && cost.every(Number.isFinite) && can(cost) };
}
export function purchaseQuote(key, selection = 1) {
    const unlock = { frigate: 5, dread: 12 }[key];
    if (unlock && s.highest + 1 < unlock && !s[key])
        return { quantity:0, affordable:false, cost:costs(key), unlock };
    return batchQuote(offset => costs(key, s[key] + offset), selection);
}
// Each completed group of five raises output without increasing input demand.
const milestone = count => 1 + .25 * Math.floor(count / 5);
export function pay(c) {
    s.ore -= c[0];
    s.aether -= c[1];
    s.credits -= c[2];
}
export const industrialTiers = [
    ['Local extraction',1],['Mining platforms',2],['Orbital refineries',6],
    ['Quantum extractors',24],['Dimensional trade',96]
];
export function industryTier() {
    return industrialTiers[Math.min(4,Math.floor((s.highest+1)/10))];
}
export function rates() {
    const scale=industryTier()[1];
    let oreIn = scale * s.drone * 2 * (1 + s.laser * .1) * milestone(s.drone);
    let oreDemand = s.refineryOn ? scale * s.refinery * 3 : 0;
    let oreOut = s.ore > 1e-7 ? oreDemand : Math.min(oreDemand, oreIn);
    let aeIn = oreOut / 3 * milestone(s.refinery);
    let aeDemand = s.tradeOn ? scale * s.trade * .75 : 0;
    let aeOut = s.aether > 1e-7 ? aeDemand : Math.min(aeDemand, aeIn);
    return { oreIn, oreOut, oreDemand, aeIn, aeOut, aeDemand, crIn: aeOut * 6 * milestone(s.trade) };
}
export function produce(dt) {
    for (let i = 0; i < 8 && dt > 1e-9; i++) {
        let r = rates();
        let o = r.oreIn - r.oreOut;
        let a = r.aeIn - r.aeOut;
        let t = dt;
        if (o < 0)
            t = Math.min(t, s.ore / -o);
        if (a < 0)
            t = Math.min(t, s.aether / -a);
        s.ore = Math.max(0, s.ore + o * t);
        s.aether = Math.max(0, s.aether + a * t);
        s.credits += r.crIn * t;
        dt -= t;
        if (s.ore < 1e-7)
            s.ore = 0;
        if (s.aether < 1e-7)
            s.aether = 0;
    }
}
