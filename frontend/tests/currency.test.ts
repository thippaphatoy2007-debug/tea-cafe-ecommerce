import assert from 'node:assert/strict';
import test from 'node:test';
import { formatSatangToBaht } from '../src/core/currency.ts';

test('formatSatangToBaht converts satang integers to Thai Baht string', () => {
  assert.equal(formatSatangToBaht(6500), '฿65.00');
  assert.equal(formatSatangToBaht(0), '฿0.00');
  assert.equal(formatSatangToBaht(125050), '฿1,250.50');
  assert.equal(formatSatangToBaht(-500), '-฿5.00');
});
