import assert from 'node:assert/strict';
import test from 'node:test';
import {searchProducts} from '../web/product-search.mjs';

const goods = [
  ['Milk, 1 litre',1,'L'], ['Milk, 2 litres',2,'L'], ['Soy milk, 1.89 litres',1.89,'L'],
  ['Butter, 454 grams',0.454,'kg'], ['Apples, per kilogram',1,'kg'], ['Eggs, 1 dozen'],
].map(([name,quantity,unit]) => ({name,unit:unit ? {quantity,unit} : null}));

test('common package searches use the published amount and dimension', () => {
  for (const q of ['1L milk','MILK 1 liter','milk, 1 litre','a litre of milk','milk 1000ml','milk 1 L']) {
    assert.deepEqual(searchProducts(goods,q), [goods[0]], q);
  }
  for (const q of ['454g butter','butter 0.454 kg','butter 454 grams','butter 0,454kg']) {
    assert.deepEqual(searchProducts(goods,q), [goods[3]], q);
  }
  assert.deepEqual(searchProducts(goods,'1kg'), [goods[4]]);
  assert.deepEqual(searchProducts(goods,'1,89L milk'), [goods[2]]);
  for (const q of ['8L milk','1kg milk','1ml','1g','1kg eggs']) {
    assert.deepEqual(searchProducts(goods,q), [], q);
  }
});
test('retain name-only matches, published labels, count units and empty searches', () => {
  assert.deepEqual(searchProducts(goods,'milk'),goods.slice(0,3));
  assert.deepEqual(searchProducts(goods,''),goods);
  assert.deepEqual(searchProducts(goods,'eggs dozen'),[goods[5]]);
  for (const item of goods) assert.ok(searchProducts(goods,item.name).includes(item));
});

test('a carton is an exact egg count and thousands separators preserve the numeric size', () => {
  for (const q of ['12 eggs','one dozen eggs','1 doz eggs','12-pack eggs','eggs 12 pack','carton of 12 eggs','12 ct eggs']) {
    assert.deepEqual(searchProducts(goods,q), [goods[5]], q);
  }
  for (const q of ['1 egg','2 dozen eggs','10 eggs','18 eggs','24 eggs','eggs 1kg']) {
    assert.deepEqual(searchProducts(goods,q), [], q);
  }
  assert.deepEqual(searchProducts(goods,'milk 1,000 mL'), [goods[0]]);
  assert.deepEqual(searchProducts(goods,'milk 1 000 millilitres'), [goods[0]]);
  assert.deepEqual(searchProducts(goods,'1,000 g apples'), [goods[4]]);
});
