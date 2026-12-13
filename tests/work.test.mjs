import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calculate,readBasket} from '../web/work-time/model.mjs';
const products=new Map([['a',{regions:{CA:[2.99,3,null]}}],['b',{regions:{CA:[3.02,6,8]}}]]);
test('compare the same grocery basket using exact monthly cents',()=>{
 const basket=readBasket('a:2,b:1',products);
 assert.equal(calculate(basket,products,'CA',0,18).time,30);
 assert.equal(calculate(basket,products,'CA',1,30).time,24);
 assert.equal(calculate(basket,products,'CA',2,18).time,null);
 for(const wage of [0,-1,undefined,NaN,Infinity])assert.equal(calculate(basket,products,'CA',1,wage).time,null);
});
test('reject unrecognized or duplicate packages and invalid counts',()=>{
 for(const value of ['a:1,a:1','x:1','a:1.2','b:-1','a:0','a:100','a:2:4'])assert.equal(readBasket(value,products),null);
});
