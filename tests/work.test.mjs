import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calculate,readBasket,compareMonths} from '../web/work-time/model.mjs';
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

test('a more expensive basket can take less time to earn',()=>{
 const basket=readBasket('a:2,b:1',products);
 const first=calculate(basket,products,'CA',0,18);
 const second=calculate(basket,products,'CA',1,30);
 assert.deepEqual(compareMonths(first,second,false,'Feb'),{
   headline:'6.0 min less in Feb',detail:'$3.00 more at checkout · Hourly pay up 66.7%'
 });
 assert.deepEqual(compareMonths(first,second,true,'Feb'),{
   headline:'$3.00 more in Feb',detail:'Work time down 6.0 min · Hourly pay up 66.7%'
 });
 assert.equal(compareMonths(first,first,false,'Jan').headline,'Same work time in Jan');
 assert.equal(compareMonths(first,first,true,'Jan').headline,'Same price in Jan');
});
test('missing wages do not erase bills, and incomplete baskets get no comparison',()=>{
 const basket=readBasket('a:2,b:1',products);
 const first=calculate(basket,products,'CA',0,18);
 const unpaid=calculate(basket,products,'CA',1,null);
 const missing=calculate(basket,products,'CA',2,18);
 assert.equal(compareMonths(first,unpaid,true,'Feb').headline,'$3.00 more in Feb');
 assert.equal(compareMonths(first,unpaid,false,'Feb',true).detail,'Enter both hourly rates.');
 for(const bill of [true,false])assert.equal(compareMonths(first,missing,bill,'Mar').headline,'Basket incomplete');
});
