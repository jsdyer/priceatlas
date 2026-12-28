import test from 'node:test';
import assert from 'node:assert/strict';
import {roundsFor,choices,playState,linkFor,compare,historyLink,opening} from '../web/cart-flip/model.mjs';
import {basketTimeline} from '../web/basket-timeline.mjs';

function fixture() {
  const prices = [[4.42,5.40],[1.84,2.17],[5.82,5.82],[5.78,5.47],[3.20,3.22],[3.95,3.86]];
  const products = ['apples','bananas','butter','eggs','milk','bread'].map((icon,i)=>({
    icon, id:'v'+i, regions:{BC:[prices[i][0]], NS:[prices[i][1]]}
  }));
  return {groups:{BC:'British Columbia',NS:'Nova Scotia'},months:['2026-10'],products};
}

test('one exact reversal with the same prices as the receipt timeline',()=>{
  const data=fixture(), [r]=roundsFor(data);
  assert.equal(r.name, opening);
  assert.deepEqual(choices(r,data.products).map(p=>p.icon),['eggs','apples','butter']);
  assert.deepEqual(compare(r),{left:2501,right:2594,difference:93});
  assert.deepEqual(compare(r,r.answer),{left:2059,right:2054,difference:-5});
  assert.equal(compare(r,data.products[3]).difference,124);
  assert.equal(compare(r,data.products[2]).difference,93);
  const url = new URL(historyLink(data,r),'https://example.org/priceatlas/cart-flip/');
  const items = new Map(url.searchParams.get('basket').split(',').map(s=>s.split(':')));
  const [entry] = basketTimeline(data,items,url.searchParams.get('areas').split(','),
    url.searchParams.get('from'),url.searchParams.get('through'));
  assert.equal(entry.gap,-93);
  assert.deepEqual(entry.flips.map(item=>item.id),[r.answer.id]);
});

test('a tie before or after, multiple reversals, missing prices and partial lists cannot qualify',()=>{
  for (const value of [4.54,5.52,4.74,null,undefined,0]) {
    const data=fixture();
    data.products[3].regions.NS=[value];
    assert.equal(roundsFor(data).length,0,String(value));
  }
  const data=fixture();
  data.products.pop();
  assert.equal(roundsFor(data).length,0);
});

test('stable URLs preserve the selected item, side order and answers across new months',()=>{
  const data=fixture();
  const [orig]=roundsFor(data);
  data.months.push('2026-11');
  for(const p of data.products) {
    p.regions.NS.push(p.regions.BC[0]);
    p.regions.BC.push(p.regions.NS[0]);
  }
  const rounds=roundsFor(data);
  assert.equal(rounds[0].name,'NS-BC-2026-11');
  assert.equal(playState('',rounds,data.products).round.name,orig.name);
  for(const r of rounds) {
    const picks=choices(r,data.products);
    assert.equal(new Set(picks).size,3);
    assert.ok(picks.includes(r.answer));
    for(const item of [null,...data.products]) {
      const parsed=playState(linkFor(r,item),rounds,data.products);
      assert.equal(parsed.round.name,r.name);
      assert.equal(parsed.removed,item);
    }
  }
  const missing=playState('#basket=bad&view=answer',rounds,data.products);
  assert.ok(missing.missing);
  assert.equal(missing.removed,null);
});
