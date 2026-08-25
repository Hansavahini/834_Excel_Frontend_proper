/**
 * Contract tests for the browser-side rules in services/api.js.
 *
 * These cover the three things the backend cannot check for us: that element
 * codes are canonicalised before they leave the browser, that mapping metadata
 * survives the trip, and — the important one — that a failed HTTP call is never
 * converted into a successful-looking result.
 *
 * Run with:  node tests/api.contract.mjs
 *
 * No test framework is configured in this project and adding one was out of
 * scope for a bug-fix pass, so this is a plain Node script with a tiny
 * assertion harness. It exits non-zero on failure, which is all a CI step needs.
 */

import assert from 'node:assert/strict';
import {
  api,
  columnsFrom,
  getArchiveHistory,
  toCanonicalElement,
  toCanonicalSegment,
  toDisplayElement,
  toMappingRule,
  validate834File
} from '../src/services/api.js';

let passed = 0;
const failures = [];

const test = async (name, fn) => {
  try {
    await fn();
    passed += 1;
    console.log(`  ok  ${name}`);
  } catch (err) {
    failures.push({ name, err });
    console.log(`FAIL  ${name}\n      ${err.message}`);
  }
};

/** Force every request through this axios instance to fail, without a network. */
const failAllRequests = (instance, error) => {
  const original = instance.defaults.adapter;
  instance.defaults.adapter = () => Promise.reject(error);
  return () => {
    instance.defaults.adapter = original;
  };
};

const httpError = (status) => {
  const err = new Error(`Request failed with status code ${status}`);
  err.response = { status, data: { detail: 'boom' } };
  return err;
};

console.log('\napi.js contract\n');

// ---------------------------------------------------------------- Issue 1

await test('Issue 1: hyphenated element codes canonicalise before submission', () => {
  assert.equal(toCanonicalElement('NM1-03', 'NM1'), 'NM103');
  assert.equal(toCanonicalElement('NM1-04', 'NM1'), 'NM104');
  assert.equal(toCanonicalElement('REF-02', 'REF'), 'REF02');
  assert.equal(toCanonicalElement('DMG-02', 'DMG'), 'DMG02');
  assert.equal(toCanonicalElement('DTP-03', 'DTP'), 'DTP03');
});

await test('Issue 1: canonical codes pass through unchanged', () => {
  assert.equal(toCanonicalElement('NM103', 'NM1'), 'NM103');
  assert.equal(toCanonicalElement('DMG03', 'DMG'), 'DMG03');
  assert.equal(toCanonicalSegment('nm1'), 'NM1');
});

await test('Issue 1: display form stays readable for the dropdowns', () => {
  assert.equal(toDisplayElement('NM103', 'NM1'), 'NM1-03');
  assert.equal(toDisplayElement('DMG-02', 'DMG'), 'DMG-02');
});

// ---------------------------------------------------------------- Issue 2

await test('Issue 2: qualifier metadata survives into the request payload', () => {
  const rule = toMappingRule(
    {
      source: 'SSN',
      segment: 'REF',
      element: 'REF-02',
      qualifier_element: 'REF-01',
      qualifier_value: '0F',
      applies_to: 'SUB',
      occurrence: 1
    },
    0
  );

  assert.equal(rule.excel_column, 'SSN');
  assert.equal(rule.segment, 'REF');
  assert.equal(rule.element, 'REF02');
  assert.equal(rule.qualifier_element, 'REF01', 'qualifier must be canonicalised too');
  assert.equal(rule.qualifier_value, '0F');
  assert.equal(rule.applies_to, 'SUB');
  assert.equal(rule.occurrence, 1);
  assert.equal(rule.column_order, 1);
});

await test('Issue 2: a rule without a qualifier omits it rather than sending blanks', () => {
  const rule = toMappingRule({ source: 'CITY', segment: 'N4', element: 'N4-01' }, 2);
  assert.equal('qualifier_element' in rule, false);
  assert.equal('qualifier_value' in rule, false);
});

// ---------------------------------------------------------------- Issue 15

await test('Issue 15: unmapped static columns stay in the column list', () => {
  const rows = [
    { source: 'FIRST NAME', segment: 'NM1', element: 'NM1-04' },
    { source: 'LOCAL', segment: '', element: '' },
    { source: 'CLASS', segment: '', element: '' }
  ];
  assert.deepEqual(columnsFrom(rows), ['FIRST NAME', 'LOCAL', 'CLASS']);
});

// ---------------------------------------------------------------- Issue 8

for (const status of [500, 403, 404, 502]) {
  await test(`Issue 8: HTTP ${status} does not become VALIDATED`, async () => {
    const restore = failAllRequests(api, httpError(status));
    try {
      const result = await validate834File(7);
      assert.notEqual(result.data.status, 'VALIDATED');
      assert.equal(result.data.status, 'VALIDATION_ERROR');
      assert.equal(result.data.isValid, false);
    } finally {
      restore();
    }
  });
}

await test('Issue 8: a network failure does not become VALIDATED', async () => {
  const restore = failAllRequests(api, new Error('Network Error'));
  try {
    const result = await validate834File(7);
    assert.equal(result.data.status, 'VALIDATION_ERROR');
    assert.equal(result.data.isValid, false);
  } finally {
    restore();
  }
});

// ---------------------------------------------------------------- Issue 7

await test('Issue 7: a failed archive fetch throws instead of returning fake rows', async () => {
  const restore = failAllRequests(api, httpError(500));
  try {
    await assert.rejects(
      () => getArchiveHistory(),
      'getArchiveHistory must propagate the failure so the UI can show an error state'
    );
  } finally {
    restore();
  }
});

// ----------------------------------------------------------------

console.log(`\n${passed} passed, ${failures.length} failed\n`);
process.exit(failures.length === 0 ? 0 : 1);
