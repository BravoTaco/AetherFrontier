import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { EXPLOSION_ATLAS, EXPLOSION_FRAMES, explosionFrame, explosionProfile, destruction } from '../src/graphics/explosions.js?v=9.6.0';
import { position } from '../src/graphics/movement.js?v=9.6.0';

test('explosion atlas exists, frames stay in range and heavy ships have staged blasts', () => {
    assert.ok(existsSync(new URL('../'+EXPLOSION_ATLAS,import.meta.url)));
    assert.equal(explosionFrame(-1),0);
    assert.equal(explosionFrame(1),EXPLOSION_FRAMES-1);
    assert.equal(explosionFrame(2),EXPLOSION_FRAMES-1);
    assert.ok(explosionProfile('dread').duration>explosionProfile('frigate').duration);
    assert.ok(explosionProfile('frigate').duration>explosionProfile('fighter').duration);
    assert.equal(explosionProfile('dread').bursts.length,3);
});
test('all destroyed ship classes stay at their death position across later frames', () => {
    for (const type of ['fighter','frigate','flagship','dread']) {
        const u={id:'A0',type,hp:0,dead:3500};
        const m={start:1000,allies:[u],enemies:[]};
        const a=position(u,m,2.5,'high'), b=position(u,m,6,'high');
        assert.equal(a.x,b.x,type); assert.equal(a.y,b.y,type);
    }
});
test('destruction is time bounded, deterministic and reduces draw work on calm quality', () => {
    function record(elapsed,quality) {
        const calls=[];const ctx=new Proxy({}, {get(_,name){return (...args)=>{calls.push([name,...args]); if(name==='createRadialGradient')return {addColorStop(){}};};},set(_,name,value){calls.push([name,value]);return true;}});
        const a={id:'A0',type:'dread',x:100,y:100,angle:.3,dead:1200,k:.8,hp:0};const copy=JSON.stringify(a);
        destruction(ctx,a,elapsed,quality,0);
        assert.equal(JSON.stringify(a),copy);
        assert.equal(calls.filter(x=>x[0]==='save').length,calls.filter(x=>x[0]==='restore').length);
        return calls;
    }
    assert.deepEqual(record(-10,'high'),[]);assert.deepEqual(record(1480,'high'),[]);
    assert.equal(JSON.stringify(record(500,'high')),JSON.stringify(record(500,'high')));
    assert.ok(record(500,'high').length>record(500,'low').length);
    assert.ok(record(500,'low').length>record(500,'calm').length);
});
