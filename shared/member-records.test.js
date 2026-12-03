import assert from 'node:assert/strict';
import { test } from 'node:test';
import { claimReference, findClaim } from './member-records.js';

test('claim reference lookup accepts common formats and only matches the exact claim', () => {
  const claim = {id:'CLM-1042',status:'In review'};
  const records = [{id:'CLM-10425'}, claim, {id:'CLM-ABCDE'}];
  for (const reference of ['CLM-1042',' clm 1042 ', 'CLM–1042','1042']) {
    assert.equal(claimReference(reference),claim.id);
    assert.equal(findClaim(records,reference),claim);
  }
  assert.equal(findClaim(records,'CLM-104'),undefined);
  assert.equal(findClaim(records,'ES-AUTO-1042'),undefined);
  assert.equal(findClaim([], 'CLM-1042'),undefined);
});
