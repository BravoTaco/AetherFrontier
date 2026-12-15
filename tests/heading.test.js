import test from 'node:test';
import assert from 'node:assert/strict';
import { angleDelta, steerHeading, updateCombatHeadings } from '../src/graphics/heading.js?v=9.5.0';
const deg = Math.PI / 180;
test('heavy ship turning is bounded and dreadnought is slower', () => {
    const f = steerHeading(0, .5, 'frigate', .05);
    const d = steerHeading(0, .5, 'dread', .05);
    assert.ok(f > d && d > 0);
    assert.ok(f <= 65 * deg * .05 + 1e-10);
    assert.ok(d <= 30 * deg * .05 + 1e-10);
});
test('turn uses shortest path across angle wrap and converges without overshooting', () => {
    assert.ok(Math.abs(angleDelta(179 * deg, -179 * deg) - 2 * deg) < 1e-10);
    let a = 179 * deg;
    for (let i=0;i<120;i++) a = steerHeading(a, -179 * deg, 'dread', .05);
    assert.ok(Math.abs(angleDelta(a, -179 * deg)) < 1e-7);
});
test('large frame gaps do not snap heading; zero delta does not turn', () => {
    assert.equal(steerHeading(0, .5, 'frigate', 10), steerHeading(0, .5, 'frigate', .1));
    assert.equal(steerHeading(.2, .5, 'dread', 0), .2);
});
test('renderer heading history survives rebuilt positions and target switches', () => {
    const history = new Map();
    function frame(type, side, y, dt) {
        const a = { id:'A0', type, hp:1, x:0, y:0, d:1, angle:0, flanking:type==='fighter' };
        const b = { id:'E0', type:'fighter', hp:1, x:50, y, d:-1, angle:Math.PI, flanking:true };
        updateCombatHeadings([a,b], { A0:a,E0:b }, [{a:'A0',b:'E0',flight:true}], history, dt);
        return a.angle;
    }
    assert.equal(frame('frigate',1,50,0),0);
    const a = frame('frigate',1,50,.05);
    const b = frame('frigate',1,50,.05);
    assert.ok(b>a && a>0);
    const c = frame('frigate',1,-50,.05);
    assert.ok(c<b && Math.abs(c-b)<=65*deg*.05+1e-10);
    assert.equal(frame('fighter',1,50,.05),0);
});
