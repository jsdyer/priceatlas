import {receipt} from '../basket.mjs';

export function readBasket(input, products) {
  const basket = new Map();
  for (const pair of (input || '').split(',')) {
    const [id,qty,extra] = pair.split(':');
    if (!products.has(id) || basket.has(id) || extra !== undefined || !/^[1-9]\d?$/.test(qty)) return null;
    basket.set(id,Number(qty));
  }
  return basket;
}

export function calculate(items, products, area, index, wage) {
  const {lines, total} = receipt(items, products, area, index);
  const time = total !== null && items.size && Number.isFinite(wage) && wage >= .01 ? total * .6 / wage : null;
  return {lines, total, time, wage};
}
