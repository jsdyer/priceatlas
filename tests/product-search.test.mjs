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

test('rank whole grocery names before less direct and partial matches', () => {
  const products = [
    'Apple juice, 2 litres', 'Apples, per kilogram',
    'Crackers and crisp breads, 200 grams', 'Flatbread and pita, 500 grams', 'White bread, 675 grams',
    'Frozen french fried potatoes, 750 grams', 'Potatoes, 4.54 kilograms', 'Potatoes, per kilogram',
    'Sweet potatoes, per kilogram', 'Frozen strawberries, 600 grams', 'Strawberries, 454 grams',
    'Chicken thigh, per kilogram', 'Canned peach, 398 millilitres', 'Cookies and sweet biscuits, 300 grams',
  ].map(name => ({name}));
  const results = q => searchProducts(products, q).map(item => products.indexOf(item));
  assert.deepEqual(results('apple'), [1,0]);
  assert.deepEqual(results('apple juice'), [0]);
  assert.deepEqual(results('bread'), [4,2,3]);
  assert.deepEqual(results('flatbr'), [3]);
  for (const q of ['potato','potatoes']) assert.deepEqual(results(q), [6,7,8,5]);
  assert.deepEqual(results('sweet potato'), [8]);
  assert.deepEqual(results('strawberry'), [10,9]);
  assert.deepEqual(results('frozen strawberry'), [9]);
  assert.deepEqual(results('chicken thighs'), [11]);
  assert.deepEqual(results('peaches'), [12]);
  assert.deepEqual(results('cookie'), [13]);
  assert.deepEqual(searchProducts(products, ''), products);
});

test('one-pound butter is an alias for the 454 g brick only', () => {
  const products = [
    ...goods,
    {name:'Peanut butter, 454 grams', unit:{quantity:0.454,unit:'kg'}},
    {name:'Butter, 450 grams', unit:{quantity:0.45,unit:'kg'}},
  ];
  for (const q of ['1 lb butter', '1lb butter', 'one pound of butter', 'butter 1 pound']) {
    assert.deepEqual(searchProducts(products, q), [goods[3]], q);
  }
  for (const q of ['2 lb butter','1 lb milk','1 lb peanut butter','butter 453 g','1 lb']) {
    assert.deepEqual(searchProducts(products, q), [], q);
  }
});
