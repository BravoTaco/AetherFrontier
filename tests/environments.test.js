import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { REGION_NAMES, ENVIRONMENT_ASSET_URLS, environmentAssetsForRegion, regionForSector, environmentBlend, environmentCompositeWeights, environmentQuality, REGION_TRANSITION_SECONDS } from '../src/graphics/background.js?v=9.6.0';
const approx=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
test('regional boundary mapping uses ten sectors per environment and caps at the final region',()=>{
 for(let r=0;r<6;r++){assert.equal(regionForSector(r*10),r);assert.equal(regionForSector(r*10+9),r);}
 assert.equal(regionForSector(999),5);assert.equal(regionForSector(-1),0);assert.equal(REGION_NAMES.length,6);
});
test('all layered environment assets exist',()=>{
 assert.equal(new Set(ENVIRONMENT_ASSET_URLS).size,ENVIRONMENT_ASSET_URLS.length);
 assert.ok(ENVIRONMENT_ASSET_URLS.length>24);
 for(const path of ENVIRONMENT_ASSET_URLS) assert.ok(existsSync(new URL('../'+path,import.meta.url)),path);
});
test('same-region battles never restart a crossfade',()=>{
 let s=environmentBlend(null,0,0);assert.deepEqual(s.weights,{0:1});
 s=environmentBlend(s,0,1);assert.deepEqual(s.weights,{0:1});
 s=environmentBlend(s,1,.3);const elapsed=s.elapsed;
 s=environmentBlend(s,1,.4);approx(s.elapsed,elapsed+.4);
});
test('crossfade is continuous at start, midpoint and completion',()=>{
 let s=environmentBlend(null,0,0);s=environmentBlend(s,1,0);
 assert.deepEqual(s.weights,{0:1,1:0});
 s=environmentBlend(s,1,REGION_TRANSITION_SECONDS/2);approx(s.weights[0],.5);approx(s.weights[1],.5);
 s=environmentBlend(s,1,REGION_TRANSITION_SECONDS/2);assert.deepEqual(s.weights,{1:1});
});
test('changing regions during a transition preserves the visible mix',()=>{
 let s=environmentBlend(null,0,0);s=environmentBlend(s,1,.9);const old=s.weights;
 s=environmentBlend(s,4,0);assert.deepEqual(s.weights,{...old,4:0});
 s=environmentBlend(s,4,.8);approx(Object.values(s.weights).reduce((a,b)=>a+b,0),1);
 s=environmentBlend(s,4,3);assert.deepEqual(s.weights,{4:1});
});
test('opaque offscreen composites preserve the intended weights',()=>{
 const weights={0:.2,2:.3,4:.5};let actual={};for(const {region,alpha} of environmentCompositeWeights(weights)){
  for(const k in actual)actual[k]*=1-alpha;actual[region]=alpha;
 }for(const [k,v] of Object.entries(weights))approx(actual[k],v);
});
test('low reduces foreground and atmosphere; calm removes motion effects',()=>{
 const high=environmentQuality('high'),low=environmentQuality('low'),calm=environmentQuality('calm');
 assert.ok(low.rocks<high.rocks&&low.stars<high.stars&&low.glows<high.glows);
 assert.deepEqual(calm,{rocks:0,stars:0,glows:0,motion:0});
});

test('later regions have independent skies and new transparent scenery selections',()=>{
 const all=Array.from({length:6},(_,r)=>environmentAssetsForRegion(r));
 assert.equal(new Set(all.map(a=>a[0])).size,6);
 for(let r=2;r<6;r++) {
   assert.match(all[r][0],/v958\.webp$/);
   const others=new Set(all.flatMap((urls,i)=>i===r?[]:urls));
   assert.ok(all[r].slice(1).filter(u=>!others.has(u)).length>=3);
 }
});
