import { test } from 'node:test';
import assert from 'node:assert/strict';
import { capUsd } from '../src/x402-cap.js';

const reqs = [{ amount: '20000' }, { amount: '50000' }]; // $0.02, $0.05

test('capUsd keeps requirements at or under the cap', () => {
  assert.deepEqual(capUsd(0.02)(2, reqs), [{ amount: '20000' }]);
});

test('capUsd returns nothing when every option is over the cap', () => {
  assert.deepEqual(capUsd(0.01)(2, reqs), []);
});
