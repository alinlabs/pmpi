import assert from 'node:assert/strict';
import test from 'node:test';
import { MemoryStorage } from '../../lib/storage.ts';
import {
  computeUsagePercent,
  formatStorageBytes,
  inspectLocalStorageUsage,
  measureJsonByteLength,
} from './storage-diagnostics.ts';

test('formatStorageBytes memformat ukuran byte menjadi B, KB, dan MB dengan konsisten', () => {
  assert.equal(formatStorageBytes(null), '—');
  assert.equal(formatStorageBytes(0), '0 B');
  assert.equal(formatStorageBytes(512), '512 B');
  assert.equal(formatStorageBytes(2048, 'en'), '2.00 KB');
  assert.equal(formatStorageBytes(2 * 1024 * 1024, 'en'), '2.00 MB');
});

test('computeUsagePercent dan measureJsonByteLength menghitung metrik penyimpanan dengan akurat', () => {
  assert.equal(computeUsagePercent(null, 1000), null);
  assert.equal(computeUsagePercent(250, 1000), 25);
  assert.equal(computeUsagePercent(5000, 1000), 100);
  assert.equal(measureJsonByteLength(null), 0);
  assert.equal(measureJsonByteLength([]), 0);
  assert.ok(measureJsonByteLength([{ id: '1', name: 'Budi' }]) > 10);
});

test('inspectLocalStorageUsage menghitung jumlah key dan total byte pada storage', () => {
  const storage = new MemoryStorage();
  storage.setItem('my-pmpi:v1:user-preferences', '{"language":"id"}');
  storage.setItem('other', '12345');

  const stats = inspectLocalStorageUsage(storage);
  assert.equal(stats.keysCount, 2);
  assert.equal(
    stats.totalBytes,
    'my-pmpi:v1:user-preferences{"language":"id"}other12345'.length,
  );
});
