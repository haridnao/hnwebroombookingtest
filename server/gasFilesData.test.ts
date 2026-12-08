import test from 'node:test';
import assert from 'node:assert/strict';
import { loadGasModules, SHEET_SCHEMAS } from './gasFilesData.ts';

test('loadGasModules loads all 8 .gs modules with non-empty source code', () => {
  const modules = loadGasModules();
  assert.equal(modules.length, 8);
  for (const mod of modules) {
    assert.equal(mod.filename.endsWith('.gs'), true);
    assert.equal(mod.code.trim().length > 50, true);
  }
});

test('SHEET_SCHEMAS defines all 5 Google Sheets tables', () => {
  assert.deepEqual(
    SHEET_SCHEMAS.map((s) => s.sheetName),
    ['Rooms', 'Bookings', 'Users', 'UsageLog', 'Settings'],
  );
});
