import test from 'node:test';
import assert from 'node:assert/strict';
import {priceHistory, priceWindow} from '../web/price-history.mjs';
import {packageSize} from '../web/flyer.mjs';

const base={unit:'g',quantity:'500'};
const offer={price:'5.89',quantity:'400',unit:'g'};

test('an offer can beat the latest month and still exceed most of the year',()=>{
  const months=priceWindow([],[], '2026-10').map(([date])=>date);
  const prices=[7.26,7.12,7.46,7.33,7.33,7.18,7.30,7.32,7.39,7.44,7.29,7.41];
  const history=priceWindow(months,prices,'2026-10');
  const result=priceHistory(history,base,offer);
  assert.deepEqual(result.rows.at(-1),{month:'2026-10',value:593n});
  assert.equal(result.low,570n);
  assert.equal(result.high,597n);
  assert.equal(result.lower,8);
  assert.equal(result.higher,4);
  assert.equal(result.equal,0);
  assert.deepEqual(priceHistory(history,base,{...offer,unit:'kg',quantity:'.4'}),result);
});

test('a calendar window excludes earlier and later prices and never fills a missing month',()=>{
  const history=priceWindow(['2025-10','2025-11','2026-07','2026-10','2026-11'],[3,6,7,null,8],'2026-10');
  assert.equal(history.length,12);
  assert.deepEqual(history[0],['2025-11',6]);
  assert.deepEqual(history.at(-1),['2026-10',null]);
  const result=priceHistory(history,base,offer);
  assert.equal(result.rows.at(-1).value,undefined);
  assert.equal(result.count,2);
  assert.equal(result.low,480n);
  assert.equal(result.high,560n);
  assert.equal(result.lower,2);
  assert.match(priceHistory(priceWindow([],undefined,'2026-10'),base,offer).error,/No monthly averages/);
});

test('round each same-size benchmark once, preserve ties, and skip a missing optional price',()=>{
  const input=[['2025-12',7.31],['2026-01',7.32],['2026-02',7.33]];
  const result=priceHistory(input,base,{...offer,price:'5.86'});
  assert.equal(result.equal,2);
  assert.equal(result.lower,1);
  assert.equal(result.higher,0);
  assert.equal(priceHistory(input,base,{...offer,price:'0'}).higher,3);
  const blank=priceHistory(input,base,{...offer,price:''});
  assert.equal(blank.high,586n);
  assert.equal(blank.lower,undefined);
  assert.match(priceHistory(input,base,{...offer,unit:'mL'}).error,/unit/);
  assert.match(priceHistory(input,base,{...offer,price:'abc'}).error,/price/);
});

test('use whole counts for tea and eggs and support pounds and litres',()=>{
  const tea=packageSize({name:'Tea (20 bags)'});
  assert.deepEqual(tea,{unit:'each',quantity:'20'});
  const month=[['2026-10',3]];
  const count={price:'6.00',unit:'each',quantity:'40'};
  assert.equal(priceHistory(month,tea,count).equal,1);
  assert.ok(priceHistory(month,tea,{...count,quantity:'1.1'}).error);
  assert.equal(priceHistory(month,{unit:'mL',quantity:'3000'},{price:'1',unit:'L',quantity:'1'}).equal,1);
  assert.equal(priceHistory(month,{unit:'g',quantity:'1000'},{price:'1.36',unit:'lb',quantity:'1'}).equal,1);
});
