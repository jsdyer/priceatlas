import test from 'node:test';
import assert from 'node:assert/strict';
import { comparePrices, monthLabel } from '../web/month-view.mjs';

const track = (label, price) => ({label, values:[price]});
test('orders the visible cents, puts absent prices last and calculates the gap above the lowest',()=>{
  const data = [track('Absent', null), track('Manitoba',7.08), track('Ontario',3.60)];
  const result = comparePrices(data);
  assert.deepEqual(result.rows.map(r=>r.cents),[360,708,null]);
  assert.match(result.summary,/Manitoba averaged \$3.48 \(96.7%\) more than Ontario/);
  assert.equal(data[0].label,'Absent');
  assert.equal(monthLabel('2026-10'),'October 2026');
});
test('rounding ties, missing observations and one price never invent a winner',()=>{
  assert.match(comparePrices([track('B',2.001),track('A',2.004)]).summary,/match to the cent/);
  assert.match(comparePrices([track('B',2),track('A',2),track('C',3)]).summary,/highest average/);
  assert.match(comparePrices([track('A',null)]).summary,/No selected area/);
  assert.match(comparePrices([track('A',2),track('B',null)]).summary,/A averaged/);
  assert.doesNotMatch(comparePrices([track('A',0),track('B',2)]).summary,/Infinity|NaN/);
});
