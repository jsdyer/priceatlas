import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {coverage,difference,directory,restore,monthKey} from '../web/northern-food-basket/model.mjs';
const rows=JSON.parse(readFileSync(new URL('../data/northern-food-basket.json',import.meta.url)));
const get=key=>rows.find(r=>r.id===key);
const [a,b]=['iqaluit','old-crow'].map(get);

test('weekly gap and annual coverage are distinct',()=>{
  assert.equal(difference(a,b,13),'Old Crow costs $187 more per week.');
  assert.equal(difference(b,a,1),'Old Crow costs $182 more per week.');
  assert.equal(coverage(a,13),'87%');
  assert.equal(coverage(b,13),'52%');
  assert.equal(coverage(a,0),'—');
  assert.equal(coverage(get('fox-lake'),1),'—');
  assert.match(difference(get('fox-lake'),a,1),/No comparison/);
  assert.match(difference(a,a,1),/different/);
});
test('the directory keeps missing prices last in either direction',()=>{
  for (const sort of ['low','high']) {
    const list=directory(rows,'',sort,13);
    assert.equal(list.length,124);
    assert.ok(list[86].costs[13]>0);
    assert.equal(list[87].costs[13],null);
  }
  assert.equal(directory(rows,'Quebec','name',1).length,22);
  assert.equal(directory(rows,'Cape Dorset','name',1)[0].id,'kinngait');
  assert.equal(directory(rows,'tete-a-la-baleine','name',1)[0].name,'Tête-à-la-Baleine');
});
test('deep links validate both communities and the published month',()=>{
  const months=['March 2011','March 2025','April 2025','March 2026'];
  assert.equal(monthKey(months[1]),'2025-03');
  assert.deepEqual(restore(rows,months,new URLSearchParams('a=average&b=iqaluit&month=2011-03')),
    {first:'average',second:'iqaluit',index:0});
  assert.deepEqual(restore(rows,months,new URLSearchParams('a=<script>&b=missing&month=2019-01')),
    {first:'iqaluit',second:'old-crow',index:3});
});
