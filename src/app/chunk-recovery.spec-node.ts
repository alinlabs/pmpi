import assert from 'node:assert/strict';
import test from 'node:test';
import {
  claimStaleModuleReload,
  isStaleModuleMismatchError,
  type StorageLike,
} from './chunk-recovery';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

test('isStaleModuleMismatchError recognizes split-React hook errors and dynamic chunk errors', () => {
  assert.equal(
    isStaleModuleMismatchError(
      new TypeError("Cannot read properties of null (reading 'useRef')"),
    ),
    true,
  );
  assert.equal(
    isStaleModuleMismatchError(
      new TypeError("Cannot read properties of null (reading 'useState')"),
    ),
    true,
  );
  assert.equal(
    isStaleModuleMismatchError(
      new Error('Invalid hook call. Hooks can only be called inside of the body of a function component.'),
    ),
    true,
  );
  assert.equal(
    isStaleModuleMismatchError(
      new TypeError('Failed to fetch dynamically imported module: https://example.com/page.tsx'),
    ),
    true,
  );
});

test('isStaleModuleMismatchError ignores unrelated application errors', () => {
  assert.equal(
    isStaleModuleMismatchError(new Error('Network request failed with status 500')),
    false,
  );
  assert.equal(
    isStaleModuleMismatchError(new TypeError("Cannot read properties of undefined (reading 'name')")),
    false,
  );
  assert.equal(isStaleModuleMismatchError(null), false);
});

test('claimStaleModuleReload allows one reload per URL within cooldown window', () => {
  const storage = createMemoryStorage();
  const err = new TypeError("Cannot read properties of null (reading 'useRef')");
  const href = 'http://localhost:3000/jobdesk';

  assert.equal(claimStaleModuleReload(err, storage, href, 10_000), true);
  // Immediately retrying on the same URL within 15s is blocked to prevent loops
  assert.equal(claimStaleModuleReload(err, storage, href, 12_000), false);
  // Navigating to a different URL or after cooldown expires allows recovery again
  assert.equal(
    claimStaleModuleReload(err, storage, 'http://localhost:3000/dokumen/hrga', 12_500),
    true,
  );
  assert.equal(claimStaleModuleReload(err, storage, href, 30_000), true);
});
