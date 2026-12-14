// Use integer hundred-thousandths of a unit (1 lb = 453.59237 g).
export const factors = {g:100000n, kg:100000000n, lb:45359237n, mL:100000n, L:100000000n, each:100000n};
const kind = unit => ({g:'mass', kg:'mass', lb:'mass', mL:'volume', L:'volume', each:'count'})[unit];
const round = (n,d) => (2n*n+d)/(2n*d);
const scaled = (value, places) => {
  const [whole, decimal=''] = value.split('.');
  return BigInt(whole + decimal.padEnd(places,'0'));
};
const currency = new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD'});
export const money = cents => currency.format(Number(cents)/100);
export const difference = cents => cents === 0n ? 'equal to the average' :
  money(cents < 0n ? -cents : cents)+(cents < 0n ? ' below' : ' above')+' the average';

export function packageSize(product) {
  let unit, quantity;
  if (product.unit && ['kg','L'].includes(product.unit.unit)) {
    unit = product.unit.unit === 'kg' ? 'g' : 'mL';
    quantity = String(Number((product.unit.quantity*1000).toFixed(5)));
  } else {
    const dozen = product.name.match(/, (\d+) dozen$/);
    if (product.name==='Tea (20 bags)') return {quantity:'20',unit:'each'};
    if (!dozen && !product.name.endsWith(', unit')) return null;
    quantity = dozen ? String(12*Number(dozen[1])) : '1';
    unit = 'each';
  }
  return {quantity,unit};
}

export function reference(product, area, month, price) {
  if (!Number.isFinite(price)) return null;
  const size=packageSize(product);
  if (!size) return null;
  return {product:product.name.split(', ')[0], area, month, base:{...size,price:price.toFixed(2)}};
}

export function compareOffer(base, {quantity, unit, price}) {
  if (!Object.hasOwn(factors,unit) || kind(unit) !== kind(base.unit))
    return {error:'Choose a unit that matches the published package.'};
  if (!/^\d{0,10}(?:\.\d{1,5})?$/.test(quantity) || !(Number(quantity)>0))
    return {error:'Enter a positive package size with up to five decimal places.'};
  if (unit==='each' && !Number.isInteger(Number(quantity))) return {error:'Enter a whole item count.'};
  const pack = scaled(base.quantity,5)*factors[base.unit];
  const size = scaled(quantity,5)*factors[unit];
  if (size*1000000n < pack) return {error:'Check the size. It would take over a million packs.'};
  const average = scaled(base.price,2);
  const benchmark = round(average*size,pack);
  if (benchmark > BigInt(Number.MAX_SAFE_INTEGER)) return {error:'Try a smaller package size.'};
  if (price==='') return {benchmark};
  if (!/^\d{0,10}(?:\.\d{1,2})?$/.test(price))
    return {error:'Enter a price of zero or more with up to two decimal places.'};
  const cost = scaled(price,2);
  const equivalent = round(cost*pack,size);
  if (equivalent > BigInt(Number.MAX_SAFE_INTEGER)) return {error:'Try a smaller price.'};
  const offer = {quantity:quantity.replace(/^\./,'0.'), unit, price:price.replace(/^\./,'0.')};
  return {offer, benchmark, cost, equivalent, delta:equivalent-average, smaller:size<pack};
}

export function explain(result,basis) {
  if (result.error) return result.error;
  if (!result.offer) return money(result.benchmark)+' for this size at the published unit rate.';
  return (result.smaller ? 'Smaller pack · ' : '')+money(result.cost)+' for '+result.offer.quantity+' '+(result.offer.unit==='each' ? 'items' : result.offer.unit)+
    ' works out to '+money(result.equivalent)+' '+basis+', '+difference(result.delta)+'. '+
    'At the average rate, your size would cost '+money(result.benchmark)+'.';
}

export function transfer(ref, offer) {
  const key = 'coolcode:basketmath:priceatlas:v1';
  const value = {...ref,version:1,created:Date.now()};
  if (offer) value.offer = offer;
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
    location.assign('/basketmath/#priceatlas');
  } catch {
    return 'Tab storage is unavailable. Enter the comparison manually in Basket Math.';
  }
}
