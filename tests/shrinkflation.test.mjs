import test from 'node:test';
import assert from 'node:assert/strict';
import {compare,readPack,importHistory,pair,readTransfer,benchmark} from '../web/shrinkflation/model.mjs';

const a={quantity:'500',unit:'g',paid:'6',packs:'1',month:'2025-10',barcode:''};
const b={quantity:'400',unit:'g',paid:'6.40',packs:'1',month:'2026-10',barcode:''};
test('same-quantity price splits into pack price and resizing, including opposing effects',()=>{
  const c=compare(a,b);
  assert.equal(c.x.perUnit,1.2);
  assert.equal(c.y.perUnit,1.6);
  assert.equal(c.priceEffect,40n);
  assert.equal(c.sizeEffect,160n);
  assert.equal(c.change,200n);
  assert.equal(c.sizeChange,-20);
  assert.equal(c.normalized,800n);
  const d=compare(a,{...b,paid:'5.60'});
  assert.equal(d.priceEffect,-40n);
  assert.equal(d.sizeEffect,140n);
  assert.equal(d.change,100n);
  const f=compare(a,{...b,paid:'4.80'});
  assert.equal(f.change,0n);assert.equal(f.unitChange,0);
});
test('multi-buys, volumes, exact lb and oz ratios, rounding and free items',()=>{
  for(const [x,y] of [[{unit:'kg',quantity:'.5'},{}],[{unit:'lb',quantity:'1'},{unit:'oz',quantity:'16'}],
                      [{unit:'mL',quantity:'500'},{unit:'L',quantity:'.5'}]]){
    const c=compare({...a,...x},{...a,...y});
    assert.equal(c.sizeChange,0);assert.equal(c.unitChange,0);
  }
  const c=compare({...a,paid:'10',packs:'3'},{...b,paid:'12.99',packs:'5'});
  assert.equal(c.change,c.priceEffect+c.sizeEffect);
  assert.equal(c.x.each,333n);
  assert.equal(compare({...a,paid:'0'},b).unitChange,null);
  assert.equal(compare(a,{...b,paid:'0'}).unitChange,-100);
});
test('reject unit, variant, date and numeric errors',()=>{
  for(const e of [{unit:'__proto__'},{quantity:'0'},{unit:'count',quantity:'.1'},{packs:'1.2'},{month:'2024-13'},{paid:'-2'},{paid:'1e3'},{paid:'2.111'},{paid:''}])
    assert.throws(()=>readPack({...a,...e}));
  assert.throws(()=>compare(b,a));
  assert.throws(()=>compare(a,{...b,unit:'L'}));
  assert.throws(()=>compare(a,{...b,barcode:'514'}));
  assert.throws(()=>compare({...a,barcode:'0514'},{...b,barcode:'514'}));
  assert.equal(compare(a,{...b,barcode:'514'},true).normalized,800n);
});
test('public comparison requires exact compatible series, geography and months',()=>{
  const data={months:[a.month,'2025-11',b.month]},prod={regions:{BC:[5,null,6]},vectors:{BC:'v12'}};
  const go=(p=prod,k='BC',start=a.month,end=b.month,u='mass')=>benchmark(data,p,k,start,end,u,{unit:'g'});
  assert.ok(Math.abs(go().change-20)<1e-10);
  assert.deepEqual(go().values,[5,null,6]);
  assert.throws(()=>go(prod,'AB'));
  assert.throws(()=>go(prod,'BC',a.month,'2025-11'));
  assert.throws(()=>go(prod,'BC','2024-01'));
  assert.throws(()=>go(prod,'BC',a.month,b.month,'volume'));
  assert.throws(()=>go(prod,'BC',b.month,b.month));
  assert.throws(()=>go({...prod,regions:{BC:[5,6]}}));
});
const row={date:'2026-01-01',family:'oats',unit:'g',quantity:500,packs:1,paid:5,basis:'before-tax',confirmed:true};
const history={schema:'coolcode-receipt-history-v1',currency:'CAD',records:[row,{...row,date:'2026-02-03'}],created:1000};
test('legacy JSON history and single-use handoffs are validated before use',()=>{
  const [x,y]=readTransfer(history,1001);
  assert.equal(x.month,'2026-01');
  for(const change of [{family:'soda'},{basis:'after-tax'},{date:'2026-01-01'},{unit:'L'}])
    assert.throws(()=>pair(x,{...y,...change}));
  for(const edit of [{date:'2026-02-30'},{confirmed:false},{packs:0},{quantity:null},{unit:'__proto__'}])
    assert.throws(()=>importHistory({...history,records:[row,{...row,...edit}]}));
  assert.throws(()=>readTransfer(history,200000));
  assert.throws(()=>readTransfer(history,900));
  assert.throws(()=>importHistory({...history,currency:'EUR'}));
});
