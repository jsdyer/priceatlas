import test from 'node:test';
import assert from 'node:assert/strict';
import { readTill } from '../web/checkout.mjs';
import { receipt, sharedSubtotal, priceGap } from '../web/basket.mjs';

const products = new Map([
  ['bread',{regions:{BC:[2.10,3.22],NS:[null,2.35]}}],
  ['milk',{regions:{BC:[4.20,4.01],NS:[4.83,4.70]}}],
]);
const items = new Map([['bread',3],['milk',1]]);
test('extend each package in cents at the exact month and area',()=>{
  assert.equal(receipt(items,products,'BC',0).total,1050);
  assert.equal(receipt(items,products,'NS',1).total,1175);
  assert.equal(receipt(new Map(),products,'BC',0).total,0);
});
test('one missing line suppresses the total but leaves other items readable',()=>{
  const result = receipt(items,products,'NS',0);
  assert.equal(result.total,null);
  assert.equal(result.lines.get('bread'),null);
  assert.equal(result.lines.get('milk'),483);
  assert.equal(receipt(items,products,'YT',1).total,null);
});
test('restore exact month pairs and quantities only when the whole shared receipt is valid',()=>{
  const state = ['BC','BC','2025-10','2024-10',false,[...items]];
  const read = value => readTill(JSON.stringify(value),['BC','NS'],['2024-10','2025-10'],products);
  assert.deepEqual(read(state).basket,items);
  for (const bad of [state.with(0,'ZZ'),state.with(2,'1990-01'),state.with(4,true),
    ...[[['bread',0]],[['milk',1.5]],[['milk',100]],[['gone',1]],[['milk',1],['milk',2]]].map(rows=>state.with(5,rows))]) {
    assert.equal(read(bad),null);
  }
});

test('matched subtotals exclude missing products on both sides and count quantities',()=>{
  const cart=new Map([['bread',3],['milk',2]]);
  const bc=receipt(cart,products,'BC',0), ns=receipt(cart,products,'NS',0);
  assert.deepEqual(sharedSubtotal(bc,ns),{count:1,a:840,b:966});
  assert.equal(sharedSubtotal(bc,receipt(cart,products,'YT',0)),null);
});
test('separate an absent package, a date outside coverage and a gap between prices',()=>{
  const months=['2025-01','2025-02','2025-03','2025-04','2025-05'];
  const row={regions:{YT:[null,1,null,3,null]}};
  const reason=i=>priceGap(row,'YT',i,months,'Whitehorse');
  assert.match(priceGap(row,'NT',1,months,'Yellowknife'),/anywhere in this table edition/);
  assert.match(reason(0),/start in Feb 2025/);
  assert.equal(reason(1),'');
  assert.match(reason(2),/Other months/);
  assert.match(reason(4),/latest price.*Apr 2025/);
});
