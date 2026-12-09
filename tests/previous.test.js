// Scope #12: restore the Previous plan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyPlan, addTable, restorePrevious } from '../app/plan.js';

test('restorePrevious swaps the plan and the previous plan', () => {
  const current = addTable(emptyPlan(), { name: 'Opened', x: 0, y: 0 });
  const previous = addTable(emptyPlan(), { name: 'Mine', x: 0, y: 0 });
  const result = restorePrevious(current, previous);
  assert.equal(result.plan.tables[0].name, 'Mine');
  assert.equal(result.previous.tables[0].name, 'Opened');
});

test('restorePrevious refuses when there is no previous plan', () => {
  assert.throws(() => restorePrevious(emptyPlan(), null), /No previous plan/);
});
