import test from 'node:test';
import assert from 'node:assert/strict';
import { s, clock, resetState } from '../src/state.js?v=9.6.1';
import { advanceLive, restoreTimeline, liveRate } from '../src/timeline.js';
import { startBattle } from '../src/combat.js?v=9.6.1-signals';

globalThis.document = { hidden:false, getElementById:()=>({}) };
function setup() {
    resetState();
    clock.last = 10000;
    s.speed = 4;
    s.drone = 1;
    startBattle(clock.last);
}
test('live speed scales production and combat together, hidden time stays normal', () => {
    setup();
    advanceLive(500,true);
    assert.equal(clock.last,12000);
    assert.equal(s.mission.next,12500);
    assert.equal(s.ore,4);
    advanceLive(500,false);
    assert.equal(clock.last,12500);
    assert.equal(s.ore,5);
    s.speed=2;
    advanceLive(250,true);
    assert.equal(clock.last,13000);
});
test('boss challenge starts and ends at exact speed boundaries', () => {
    setup();
    s.queued=true;
    s.challengeTarget=4;
    s.mission.result='win';
    s.mission.end=10500;
    advanceLive(225,true);
    assert.equal(clock.last,10600);
    assert.equal(liveRate(s.mission,true),1);
    s.normalBoss=false;
    assert.equal(liveRate(s.mission,true),4);
    s.normalBoss=true;
    s.mission.result='win';
    s.mission.end=11000;
    advanceLive(500,true);
    assert.equal(clock.last,11400);
    assert.equal(liveRate(s.mission,true),4);
});
test('offline time uses real elapsed time even when simulation is ahead', () => {
    setup();
    s.last=clock.last;
    s.wallSaved=2000;
    assert.equal(restoreTimeline(3000),1);
    assert.equal(clock.last,11000);
    assert.equal(s.ore,2);
    assert.equal(clock.wall,3000);
});
test('old saves without a wall timestamp still resume correctly', () => {
    setup();
    s.last=clock.last;
    assert.equal(restoreTimeline(12000),2);
    assert.equal(clock.last,12000);
});
