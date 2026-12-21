import test from 'node:test';
import assert from 'node:assert/strict';
import {starterLists, addMissing, receiptOptions, makeSlip, largestGap} from '../web/market-list.mjs';

const names = ['Milk, 1 litre', 'Butter, 454 grams', 'White bread, 675 grams',
  'Bananas, per kilogram', 'Eggs, 1 dozen', 'Apples, per kilogram'];
const products = names.map((name, i) => ({name, id:'v' + i, regions:{BC:[null, 1.23], NS:[2.55, 1.11]}}));
const data = {products, months:['2024-09', '2024-10']};

test('use only complete starter lists and preserve all original package counts', () => {
  assert.equal(starterLists(products.slice(1)).length, 0);
  const [list] = starterLists(products);
  const basket = new Map([['v0', 2], ['other', 4]]);
  addMissing(list.items, basket);
  addMissing(list.items, basket);
  assert.equal(basket.size, 7);
  assert.deepEqual([...basket.values()], [2,4,1,1,1,1,1]);
});

test('a single month supplies one column per selected area, with local areas first', () => {
  assert.deepEqual(receiptOptions(['CA','NS','BC'], ['2024-10','2024-10']).map(o => o.key),
    ['NS/2024-10', 'BC/2024-10', 'CA/2024-10']);
  const basket = new Map([['v0', 2]]);
  const slip = makeSlip(data, basket, receiptOptions(['NS'], ['2024-10','2024-10']));
  assert.deepEqual(slip.totals, [222]);
  assert.deepEqual(slip.lines.get('v0').amounts, [222]);
  assert.equal(slip.matched, null);
});

test('an unavailable package never counts as zero, and matched subtotals use identical lines', () => {
  const milk = {name:'Milk', id:'milk', regions:{BC:[3.06,3.27]}};
  const columns = receiptOptions(['BC'], data.months);
  const basket = new Map([['milk',3], ['v2',2]]);
  const slip = makeSlip({...data, products:[...products,milk]}, basket, columns);
  assert.deepEqual(slip.totals, [1227, null]);
  assert.deepEqual(slip.matched, {count:1, a:981, b:918});
  const none = makeSlip(data, new Map([['v2',2]]), columns);
  assert.equal(none.matched, null);
});

test('removing a line can change which basket costs less, using all packages in that line', () => {
  const lines = new Map([
    ['fruit', {name:'Apples', count:2, amounts:[540,442]}],
    ['bread', {name:'Bread', count:1, amounts:[200,205]}],
  ]);
  assert.deepEqual(largestGap({totals:[740,647], lines}),
    {name:'Apples', count:2, gap:98, tied:false, without:-5});
  assert.equal(largestGap({totals:[null,647], lines}),null);
  assert.equal(largestGap({totals:[740], lines}),null);
  lines.get('bread').amounts = [200,298];
  assert.equal(largestGap({totals:[740,740], lines}).tied,true);
});
