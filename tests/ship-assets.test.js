import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { SHIP_SPRITE_URLS } from '../src/graphics/ship-assets.js?v=9.5.3';

test('all factions reference included HD combat sprites', () => {
    for (const [faction, ships] of Object.entries(SHIP_SPRITE_URLS)) {
        for (const type of ['fighter', 'frigate', 'dread']) {
            assert.equal(ships[type], `assets/ships/${faction}-${type}-v944.webp`);
        }
        for (const url of Object.values(ships)) {
            assert.ok(existsSync(new URL('../' + url, import.meta.url)), `Missing sprite: ${url}`);
        }
    }
});

test('player flagship uses the included V9.4.5 artwork', () => {
    assert.equal(SHIP_SPRITE_URLS.allied.flagship, "assets/ships/allied-flagship-v945.webp");
    assert.ok(existsSync(new URL("../" + SHIP_SPRITE_URLS.allied.flagship, import.meta.url)));
});
