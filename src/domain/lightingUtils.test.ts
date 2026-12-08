import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRoomCeilingLightTarget,
  getLightingConfig,
  resolveLightingPresetFromHour,
} from './lightingUtils';

test('resolveLightingPresetFromHour maps local hours accurately', () => {
  assert.equal(resolveLightingPresetFromHour(7), 'morning');
  assert.equal(resolveLightingPresetFromHour(10), 'morning');
  assert.equal(resolveLightingPresetFromHour(11), 'noon');
  assert.equal(resolveLightingPresetFromHour(15), 'noon');
  assert.equal(resolveLightingPresetFromHour(16), 'evening');
  assert.equal(resolveLightingPresetFromHour(18), 'evening');
  assert.equal(resolveLightingPresetFromHour(19), 'night');
  assert.equal(resolveLightingPresetFromHour(2), 'night');
});

test('getLightingConfig resolves auto mode using provided Date and boosts indoor lights at night', () => {
  const morningCfg = getLightingConfig('auto', new Date(2026, 11, 8, 8, 30));
  const nightCfg = getLightingConfig('auto', new Date(2026, 11, 8, 20, 0));

  assert.equal(morningCfg.preset, 'morning');
  assert.equal(nightCfg.preset, 'night');
  assert.ok(nightCfg.indoorLightIntensity > morningCfg.indoorLightIntensity);
  assert.ok(nightCfg.roomCeilingLightIntensity > morningCfg.roomCeilingLightIntensity);
  assert.ok(nightCfg.screenEmissiveIntensity > morningCfg.screenEmissiveIntensity);
});

test('computeRoomCeilingLightTarget powers ceiling lights only when room status is IN_USE', () => {
  const nightCfg = getLightingConfig('night');

  assert.equal(computeRoomCeilingLightTarget('IN_USE', nightCfg), nightCfg.roomCeilingLightIntensity);
  assert.ok(computeRoomCeilingLightTarget('IN_USE', nightCfg) > 0);
  assert.equal(computeRoomCeilingLightTarget('AVAILABLE', nightCfg), 0);
  assert.equal(computeRoomCeilingLightTarget('BOOKED', nightCfg), 0);
  assert.equal(computeRoomCeilingLightTarget('MAINTENANCE', nightCfg), 0);
});
