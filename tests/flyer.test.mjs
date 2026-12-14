import test from 'node:test';
import assert from 'node:assert/strict';
import {compareOffer, explain, reference} from '../web/flyer.mjs';

const product = {name:'Block cheese, 500 grams',unit:{unit:'kg',quantity:0.5}};
const {base} = reference(product,'British Columbia','2026-10',7.41);
const offer = {quantity:'400',unit:'g',price:'6.49'};

test('keeps the original pack for transfer and rounds only after scaling',()=>{
  const result = compareOffer(base,offer);
  assert.equal(result.delta,70n);
  assert.equal(result.benchmark,593n);
  assert.equal(result.equivalent,811n);
  assert.deepEqual(result.offer,offer);
  assert.match(explain(result,'for 500 g'),/Smaller pack.*\$8.11.*\$0.70 above/);
  assert.equal(compareOffer(base,{...offer,unit:'kg',quantity:'.4'}).delta,70n);
  assert.equal(compareOffer(base,{...offer,price:'0.02'}).equivalent,3n);
  assert.equal(compareOffer(base,{...offer,price:'0'}).delta,-741n);
});

test('missing, unknown, conflicting and incomplete inputs do not contribute',()=>{
  assert.equal(reference(product,'CA','2026-01',null),null);
  assert.equal(reference({name:'Unknown'},'CA','2026-01',5),null);
  for (const change of [{unit:'mL'},{price:'1.234'},{price:''},{quantity:'0'},{quantity:'1e3'}])
    assert.equal(compareOffer(base,{...offer,...change}).equivalent,undefined);
});

test('whole counts and litre conversion work for packages beyond the guides',()=>{
  const carton = reference({name:'Eggs, 1 dozen'},'CA','2026-01',5).base;
  assert.equal(compareOffer(carton,{price:'6',unit:'each',quantity:'18'}).delta,-100n);
  assert.ok(compareOffer(carton,{price:'6',unit:'each',quantity:'2.5'}).error);
  const drink = reference({name:'New drink',unit:{unit:'L',quantity:1.89}},'CA','2026-01',4).base;
  assert.equal(compareOffer(drink,{price:'3',unit:'mL',quantity:'1000'}).delta,167n);
});
