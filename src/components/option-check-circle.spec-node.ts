import assert from 'node:assert/strict';
import test from 'node:test';
import { getOptionCheckCircleClassName } from './option-check-circle';

test('getOptionCheckCircleClassName uses full blue background with white check when selected and empty circle when unselected', () => {
  const selectedClass = getOptionCheckCircleClassName(true);
  assert.ok(selectedClass.includes('rounded-full'));
  assert.ok(selectedClass.includes('bg-brand'));
  assert.ok(selectedClass.includes('border-brand'));
  assert.ok(selectedClass.includes('text-white'));

  const unselectedClass = getOptionCheckCircleClassName(false);
  assert.ok(unselectedClass.includes('rounded-full'));
  assert.ok(unselectedClass.includes('bg-surface'));
  assert.ok(unselectedClass.includes('border-border-strong'));
  assert.equal(unselectedClass.includes('bg-brand'), false);
});
