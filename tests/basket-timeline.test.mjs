import test from 'node:test';
import assert from 'node:assert/strict';
import {basketTimeline} from '../web/basket-timeline.mjs';

const items = new Map([['a',1],['b',1],['c',1]]);
function timeline(differences, quantities = items, months = differences.map((_,i)=>'2025-0'+(i+1))) {
  const products = ['a','b','c'].map((id,i)=>({id,regions:{
    BC:differences.map(row => row[i] == null ? null : (500+row[i])/100), NS:months.map(()=>5)
  }}));
  return basketTimeline({products,months}, quantities,['BC','NS'],months[0],months.at(-1));
}
const ids = rows => rows.map(line => line.id);

test('exact quantities determine the leader and reversing the sign is a separate test',()=>{
  const rows = timeline([[45,-29,-31],[31,-46,-32],[9,-98,-33]]);
  assert.deepEqual(rows.map(r => ids(r.leaders)),[['a'],['b'],['b']]);
  assert.deepEqual(rows.map(r => r.event),['','New leader','']);
  assert.deepEqual(ids(rows[0].flips),['b','c']);
  const [more] = timeline([[45,-29,-31]],new Map([['a',1],['b',3],['c',1]]));
  assert.equal(more.leaders[0].quantity,3);
  assert.equal(more.leaders[0].gap,-87);
  assert.deepEqual(ids(more.flips),['b']);
});

test('opposite ties keep both directions and a tied or empty remainder never counts as a flip',()=>{
  const rows = timeline([[50,-50,0],[-50,50,0],[50,-50,3],[50,0,0],[0,0,0],[0,0,0],[0,5,0]]);
  assert.deepEqual(ids(rows[0].leaders),['a','b']);
  assert.deepEqual(rows[0].leaders.map(line=>line.gap),[50,-50]);
  assert.equal(rows[0].gap,0);
  assert.deepEqual(rows[0].flips,[]);
  assert.equal(rows[1].event,'');
  assert.deepEqual(ids(rows[2].flips),['a']);
  assert.deepEqual(rows[3].flips,[]);
  assert.equal(rows[3].event,'New leader');
  assert.equal(rows[4].event,'All lines equal');
  assert.deepEqual(rows[4].leaders,[]);
  assert.equal(rows[5].event,'');
  assert.equal(rows[6].event,'First difference');
  assert.deepEqual(timeline([[10,2,2]],new Map()),[]);
});

test('an incomplete month or absent calendar month interrupts the sequence',()=>{
  const rows = timeline([[1,2,3],[900,null,222],[8,1,1]]);
  assert.equal(rows[1].gap,null);
  assert.equal(rows[1].left,null);
  assert.equal(rows[1].right,1500);
  assert.deepEqual(ids(rows[1].missing),['b']);
  assert.deepEqual(rows[1].leaders,[]);
  assert.deepEqual(rows[1].flips,[]);
  assert.equal(rows[2].event,'After a gap');
  assert.equal(timeline([[1,2,3],[8,1,1]],items,['2025-01','2025-03'])[1].event,'After a gap');
});

test('October 2026 BC and Nova Scotia example uses full package totals in integer cents',()=>{
  const products = ['apples','bananas','butter','eggs','milk','bread'].map((id,i)=>({id,regions:{
    BC:[[4.42,1.84,5.82,5.78,3.20,3.95][i]], NS:[[5.40,2.17,5.82,5.47,3.22,3.86][i]]
  }}));
  const data={products,months:['2026-10']};
  const amounts=new Map(products.map(p=>[p.id,1]));
  const run=()=>basketTimeline(data,amounts,['BC','NS'],'2026-10','2026-10')[0];
  const row=run();
  assert.deepEqual([row.left,row.right,row.gap],[2501,2594,-93]);
  assert.deepEqual(ids(row.leaders),['apples']);
  assert.deepEqual(ids(row.flips),['apples']);
  amounts.delete('apples');
  assert.equal(run().gap,5);
});
