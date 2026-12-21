import test from 'node:test';
import assert from 'node:assert/strict';
import {rankChanges} from '../web/market-year.mjs';

const rows = [
  {name:'Tea', before:2, after:1, change:-50},
  {name:'Eggs', before:4, after:5, change:25},
  {name:'Beef', before:20, after:18, change:-10},
  {name:'Coffee', before:10, after:10, change:0},
];

test('rank by movement per published package or percent without changing the shared rows', () => {
  assert.deepEqual(rankChanges(rows,'percent').map(r=>r.name), ['Tea','Eggs','Beef','Coffee']);
  assert.deepEqual(rankChanges(rows,'dollars').map(r=>r.name), ['Beef','Eggs','Tea','Coffee']);
  assert.deepEqual(rankChanges(rows,'dollars','down'), [rows[2],rows[0]]);
  assert.deepEqual(rankChanges(rows,'percent','up'), [rows[1]]);
  assert.deepEqual(rankChanges(rows,'percent','same'), [rows[3]]);
  assert.equal(rows[0].name, 'Tea');
});

test('equal cent movements use name order even at different price levels', () => {
  const a = {name:'A', before:10, after:10.01, change:.1};
  const b = {name:'B', before:1, after:1.01, change:1};
  assert.deepEqual(rankChanges([b,a],'dollars'), [a,b]);
  assert.deepEqual(rankChanges([b,a],'dollars','down'), []);
});
