import test from 'node:test';
import assert from 'node:assert/strict';
import {quote,parseClipping,compatible,displayAmount} from '../web/flyer-deals/model.mjs';
import {priceHistory,priceWindow} from '../web/price-history.mjs';
import {packageSize,reference} from '../web/flyer.mjs';

const deal=(size,unit,price,packs='1')=>({size,unit,price,packs});
const pair=[deal('400','g','8','2'),deal('500','g','5.49')];
const goal=(need,unit='g',limit='')=>({need,unit,limit});

test('a cheaper unit price loses at the till until the quantity rises',()=>{
  const first=quote(goal('450'),pair);
  assert.equal(first.cheapest,'B');
  assert.equal(first.rate,'A');
  assert.equal(first.gap,251n);
  assert.deepEqual(first.rows[0].bundle,{quantity:'800',unit:'g',price:'8'});
  assert.equal(first.rows[0].totalPacks,2n);
  assert.equal(displayAmount(first.rows[0].extra,'g'),'350 g');
  const second=quote(goal('0,55','kg'),pair);
  assert.equal(second.cheapest,'A');
  assert.equal(second.gap,298n);
  assert.equal(second.rows[1].groups,2n);
});

test('the usable rate can flip without changing checkout totals',()=>{
  const capped=quote(goal('450','g','500'),pair);
  assert.equal(capped.rate,'A');
  assert.equal(capped.usable,'B');
  assert.equal(capped.rows[0].usableRate,1.6);
  assert.equal(displayAmount(capped.rows[0].unused,'g'),'300 g');
  assert.throws(()=>quote(goal('450','g','449'),pair),/must cover/);
});

test('exact ceilings and ties across kg, g, lb, mL, L, and counts',()=>{
  const mass=quote(goal('.3','kg'),[deal('100','g','1'),deal('0.3','kg','3')]);
  assert.equal(mass.rows[0].groups,3n);
  assert.equal(mass.rate,'Tie');
  assert.equal(mass.cheapest,'Tie');
  const weight=quote(goal('453.59237'),[deal('1','lb','1'),deal('453.59237','g','1')]);
  assert.equal(weight.usable,'Tie');
  const liquid=quote(goal('2','L'),[deal('250','mL','1.50','4'),deal('1','L','1,74')]);
  assert.equal(liquid.rows[0].totalPacks,8n);
  assert.equal(liquid.rows[1].cost,348n);
  const eggs=quote(goal('14','each'),[deal('12','each','3'),deal('18','each','5')]);
  assert.equal(eggs.cheapest,'B');
  assert.equal(eggs.rate,'A');
});

test('invalid units, quantities, counts, prices and excessive repeats are rejected',()=>{
  assert.throws(()=>quote(goal('1','L'),pair),/Match the units/);
  assert.throws(()=>quote(goal('1.5','each'),pair),/whole numbers/);
  for(const offer of [deal('0','g','1'),deal('2','g','1.195'),deal('2','g','-3'),
    deal('1','g','2','1.5'),deal('1','g','1','0'),deal('0.00001','g','1')]){
    assert.throws(()=>quote(goal('100'),[pair[0],offer]),/Offer B/);
  }
});

test('suggests one clear clipping and flags membership, limits, and nested bundles',()=>{
  assert.deepEqual(parseClipping('400g 2 for $8'),{size:'400',unit:'g',price:'8',packs:'2',warnings:[]});
  assert.deepEqual(parseClipping('2 pour 8,99 $ 400 g'),{size:'400',unit:'g',price:'8.99',packs:'2',warnings:[]});
  assert.equal(parseClipping('2/$8 500g').packs,'2');
  assert.equal(parseClipping('6 × 355 mL $4.99').packs,'6');
  assert.equal(parseClipping('12 eggs $3').unit,'each');
  const cents=parseClipping('250g 75¢ for members. Limit 2');
  assert.equal(cents.price,'0.75');
  assert.equal(cents.warnings.length,2);
  assert.equal(parseClipping('2 for $8 4x125g').packs,'');
  assert.equal(parseClipping('500 g member $6.00 or $7.00').price,'');
  assert.equal(parseClipping('500 mL or 300 mL $4.99').size,'');
  assert.equal(parseClipping('LIMIT 1 $4.00/100 g').price,'');
  assert.equal(parseClipping('LIMIT 1 $4.00 250 g').price,'4.00');
});

test('uses a whole bundle for the benchmark and never substitutes a missing endpoint',()=>{
  const product={name:'Block cheese, 500 grams',unit:{quantity:0.5,unit:'kg'}};
  assert.ok(compatible(product,'mass'));
  assert.ok(!compatible(product,'volume'));
  const {rows}=quote(goal('450'),pair);
  const history=priceWindow(['2026-09','2026-10'],[5.5,null],'2026-10');
  const result=priceHistory(history,packageSize(product),rows[0].bundle);
  assert.equal(result.rows.at(-2).value,880n);
  assert.equal(result.rows.at(-1).value,undefined);
  assert.equal(result.count,1);
  assert.equal(result.lower,0);
  assert.equal(reference(product,'BC','2026-10',history.at(-1)[1]),null);
});
