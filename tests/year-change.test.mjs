import test from 'node:test';
import assert from 'node:assert/strict';
import {annualChanges} from '../web/year-change.mjs';

test('exact calendar endpoints, comparable products only, sorted by percentage',()=>{
  const data={months:['2024-02','2024-04','2025-02'],products:[
    [10,null,9],[1,null,.5],[3,null,3],[10,12,14],[null,1,9],[0,3,9],[1,2,null]
  ].map((values,id)=>({id,name:String(id),regions:{BC:values}}))};
  const result=annualChanges(data,'BC','2025-02');
  assert.equal(result.previous,'2024-02');
  assert.deepEqual(result.rows.map(r=>r.change),[40,0,-10,-50]);
  assert.deepEqual(result.lower.map(r=>r.id),[1,0]);
  assert.equal(result.higher.length,1);
  assert.equal(result.same,1);
  assert.equal(annualChanges(data,'BC','2024-04').rows.length,0);
  assert.equal(annualChanges(data,'NS','2025-02').rows.length,0);
});
