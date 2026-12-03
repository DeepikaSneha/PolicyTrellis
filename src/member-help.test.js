import assert from 'node:assert/strict';
import { test } from 'node:test';
import { memberHelp } from './member-help.js';
import { recordKey } from '../shared/member-records.js';

test('existing-plan queries report the signed-in account tier and next payment', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const records = {
    member1: {
      claims: [],
      policies: [{ product: 'auto', id: 'ES-AUTO-1', level: 1, premium: 155, months: 6,
        start: '2026-01-31', payments: [{ installment: 1, amount: 155 }] }],
    },
    member2: { policies: [], claims: [] },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem: (key) => key === recordKey ? JSON.stringify(records) : null },
  });
  try {
    for (const question of ['what is my existing plan', 'what is my current plan', 'what my recent plan', 'am I on Basic or Premium?']) {
      const answer = memberHelp(question, { id: 'member1' });
      assert.match(answer.text, /Premium.*\$155\.00 due Feb 28, 2026.*installment 2 of 6/);
      assert.equal(answer.href, undefined);
    }
    for (const question of ['నా ప్రస్తుత ప్లాన్ ఏమిటి?', 'what my recent plan']) {
      const answer = memberHelp(question, { id: 'member1' }, 'te-IN');
      assert.match(answer.text, /ప్రీమియం.*\$155\.00.*చెల్లించాల్సిన తేదీ/);
    }
    const empty = memberHelp('what is my existing plan', { id: 'member2' });
    assert.match(empty.text, /no insurance plan saved.*no payments due/i);
    assert.equal(empty.label, 'Get insurance');
    assert.equal(memberHelp('what types of insurance do you have?', { id: 'member1' }), null);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
});

test('claim guidance never interprets a deductible or covered-loss amount as a claim reference', () => {
  assert.equal(memberHelp('If I choose a $1,000 deductible, how much do I pay when filing a claim?', null), null);
  assert.equal(memberHelp('How much will a claim for $5000 of covered damage pay?', null), null);
  assert.equal(memberHelp('Check claim reference 5000', null)?.href, '/#claims/CLM-5000');
});
