/** Sum the same published packages only when every observation exists. */
export function basketTotal(products, quantities, area, index) {
  const missing = [];
  let total = 0;
  for (const product of products) {
    const price = product.regions[area]?.[index];
    const quantity = quantities.get(product.id);
    if (!Number.isFinite(price)) {
      missing.push(product.name);
    } else {
      total += price * quantity;
    }
  }
  return { total: missing.length || !products.length ? null : total, missing };
}

export function receipt(items, byId, code, monthIndex) {
  const lines = new Map();
  let total = 0;
  for (const [id, count] of items) {
    const price = byId.get(id).regions[code]?.[monthIndex];
    const cents = Number.isFinite(price) ? Math.round(price * 100) * count : null;
    lines.set(id,cents);
    total = total === null || cents === null ? null : total + cents;
  }
  return {lines,total};
}

/** Compare identical quantities. Missing on either side excludes that product from both. */
export function sharedSubtotal(left,right) {
  let a=0,b=0,count=0;
  for (const [id,value] of left.lines) {
    const other=right.lines.get(id);
    if (!Number.isFinite(value) || !Number.isFinite(other)) continue;
    a+=value;
    b+=other;
    count++;
  }
  return count ? {count,a,b} : null;
}

const dates = new Intl.DateTimeFormat('en-CA',{month:'short',year:'numeric',timeZone:'UTC'});
const label = month => dates.format(new Date(month+'-15T12:00Z'));
export function priceGap(product, code, index, months, area) {
  const values=product.regions[code] || [];
  if (Number.isFinite(values[index])) return '';
  const first=values.findIndex(Number.isFinite);
  if (first<0) return 'No published price for this package in '+area+' anywhere in this table edition.';
  if (index<first) return area+' prices for this package start in '+label(months[first])+'.';
  const last=values.findLastIndex(Number.isFinite);
  if (index>last) return 'The latest price for this package in '+area+' is from '+label(months[last])+'.';
  return 'No published '+area+' price for '+label(months[index])+'. Other months have prices.';
}
