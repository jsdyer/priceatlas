import {receipt} from '../basket.mjs';

export {readBasket} from '../basket.mjs';

export function calculate(items, products, area, index, wage) {
  const {lines, total} = receipt(items, products, area, index);
  const time = total !== null && items.size && Number.isFinite(wage) && wage >= .01 ? total * .6 / wage : null;
  return {lines, total, time, wage};
}
