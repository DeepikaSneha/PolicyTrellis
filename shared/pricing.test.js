import test from 'node:test';
import assert from 'node:assert/strict';
import { pricing, estimatePremium } from './pricing.js';
import { products } from '../website/products.js';

test('all categories reproduce their listed rates at their target and calculate total installments', () => {
  for (const product of products) for (let level=0;level<2;level++) {
    const rate=estimatePremium(product,level,pricing[product.id].limits[level]);
    assert.equal(rate.monthly,product.plans[level][0]);
    assert.equal(rate.total,rate.monthly * rate.months);
  }
  assert.deepEqual(estimatePremium(products.find(product=>product.id==='home'),0,40000),{monthly:46.2,months:12,total:554.4});
  assert.equal(estimatePremium(products.find(product=>product.id==='health'),0,1.5),null);
});
