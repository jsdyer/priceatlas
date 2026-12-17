import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chartBasket,comparisonStart,focusArea,monthsOld,onwardLinks,packPrices,yearGap} from '../web/choices.mjs';
import {readBasket} from '../web/work-time/model.mjs';
import {basketTotal} from '../web/basket.mjs';

const make = (id,name,quantity,unit,prices)=>({id,name,unit:{unit,quantity},regions:{BC:prices}});
const milk = [
  make('v1','Milk, 1 litre',1,'L',[3.20,2,2]),
  make('v2','Milk, 2 litres',2,'L',[5.67,null,4]),
  make('v3','Milk, 4 litres',4,'L',[6.28,null,null]),
];

test('uses each published size, rounds half cents up and never promotes a lone price or tie',()=>{
  const rows = packPrices(milk,milk[0],'BC',0);
  assert.deepEqual(rows.map(r=>r.rate), [320n,284n,157n]);
  assert.deepEqual(rows.map(r=>r.lowest),[false,false,true]);
  for (const month of [1,2]) {
    const incomplete = packPrices(milk,milk[0],'BC',month);
    assert.equal(incomplete.at(-1).rate, undefined);
    assert.ok(!incomplete.some(r=>r.lowest));
  }
  assert.deepEqual(packPrices(milk,{name:'Milk powder, 1 litre'},'BC',0),[]);
  assert.deepEqual(packPrices(milk,milk[2],'BC',-1),[]);
});

test('loose produce and bags are priced per kilogram, unrelated or incompatible packages are excluded',()=>{
  const products=[make('v4','Potatoes, 4.54 kilograms',4.54,'kg',[6.53]),
    make('v5','Potatoes, per kilogram',1,'kg',[4.64]), ...milk];
  assert.deepEqual(packPrices(products, products[0],'BC',0).map(r=>r.rate),[464n,144n]);
  products[1].unit.unit='L';
  assert.equal(packPrices(products, products[0],'BC',0).length,1);
});

test('sends the whole basket, quantities, area and exact dates to both readers',()=>{
  const basket=new Map([['v2',2],['v1',1]]);
  const links=onwardLinks(basket,milk,['CA','BC'],['2025-10','2026-10']);
  for(const key of ['receipt','work']) {
    const query=new URL(links[key],'https://coolcode.ca/priceatlas/').searchParams;
    assert.deepEqual(readBasket(query.get('basket'),new Map(milk.map(p=>[p.id,p]))),basket);
    assert.equal(query.get(key==='receipt'?'left':'area'),'BC');
    assert.equal(query.get('right'),'CA');
    assert.equal(query.get('a'),'2025-10');
    assert.equal(query.get(key==='receipt'?'month':'b'),'2026-10');
  }
  assert.equal(focusArea(['CA','QC','BC']),'CA');
  assert.equal(onwardLinks(new Map([['v1',100]]),milk,['CA'],[]),null);
  assert.equal(onwardLinks(new Map([['unknown',3]]),milk,['CA'],[]),null);
  assert.equal(basketTotal(milk.slice(0,2),basket,'BC',0).total,14.54);
  assert.equal(basketTotal(milk.slice(0,2),basket,'BC',1).total,null);
});

test('annual change and snapshot age are by calendar month, without backfilling gaps',()=>{
  const months=['2025-10','2025-11','2026-10'];
  assert.deepEqual(yearGap(milk[0],months,'BC','2026-10'),{previous:'2025-10',change:-120});
  assert.equal(yearGap(milk[2],months,'BC','2026-10'),null);
  assert.equal(yearGap(milk[2],months,'BC','2025-10'),null);
  assert.equal(monthsOld('2026-10',new Date('2027-01-01T00:03:00Z')),3);
});

test('old receipts anchor comparisons to the receipt, and the chart restores both areas and counts',()=>{
  const months=['2017-01','2019-06','2020-06','2025-10','2026-10'];
  assert.equal(comparisonStart(months,'2020-06'), '2019-06');
  assert.equal(comparisonStart(months,'2020-06','2017-01'), '2017-01');
  assert.equal(comparisonStart(months,'2019-06','bad'), '2017-01');
  assert.equal(comparisonStart(months,'2017-01'), '2017-01');
  const url=new URL(chartBasket(new Map([['eggs',2],['bread',1]]),['ON','BC'],'2020-06','2019-06'),'https://coolcode.ca/priceatlas/work-time/');
  assert.equal(url.hash,'#basket');
  assert.deepEqual(Object.fromEntries(url.searchParams),{product:'eggs',areas:'ON,BC',from:'2019-06',through:'2020-06',month:'2019-06',basket:'eggs:2,bread:1'});
});
