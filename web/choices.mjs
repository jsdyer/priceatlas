// Package families are reviewed pairs, never a fuzzy product-name match.
import {compareOffer, packageSize} from './flyer.mjs';
import {subtractMonths} from './series.mjs';

const groups = [
  ['Milk, 1 litre', 'Milk, 2 litres', 'Milk, 4 litres'],
  ...['Oranges','Onions'].map(name=>[name+', per kilogram', name+', 1.36 kilograms']),
  ['Potatoes, per kilogram', 'Potatoes, 4.54 kilograms'],
];

export function packPrices(products, product, area, index) {
  const family = groups.find(labels=>labels.includes(product?.name));
  if (!family || !product.unit || index < 0) return [];
  const rows = [];
  for (const name of family) {
    const item = products.find(p=>p.name===name);
    if (item?.unit?.unit !== product.unit.unit) continue;
    const price = item.regions[area]?.[index];
    const unit = item.unit.unit;
    const pack = packageSize(item);
    if (!pack) continue;
    const rate = Number.isFinite(price) && price>0
      ? compareOffer({...pack,price:price.toFixed(2)}, {quantity:'1',unit,price:''}).benchmark : undefined;
    const label = name.endsWith('per kilogram') ? 'Loose · 1 kg' : item.unit.quantity+' '+unit;
    rows.push({id:item.id,label,price,unit,rate});
  }
  const available=rows.filter(r=>r.rate!==undefined);
  for (const row of available) {
    row.lowest = available.length>1 && available.every(other=>other===row || other.rate>row.rate);
  }
  return rows;
}

export function focusArea(areas) {
  const regions=areas.filter(code=>code!=='CA');
  return regions.length===1 ? regions[0] : areas[0];
}

// Only published vectors, integer package counts, dates and area codes travel.
export function onwardLinks(items, products, areas, dates) {
  if (!items.size || !areas.length) return null;
  const list=[];
  for(const [id,count] of items) {
    if(!products.some(product=>product.id===id) || !Number.isInteger(count) || count<1 || count>99) return null;
    list.push(id+':'+count);
  }
  const basket=list.join(',');
  const area=focusArea(areas);
  const second=areas.find(c=>c!==area && c!=='CA') || (area==='CA'?'BC':'CA');
  return {area,second,
    receipt:'./receipt-time-machine/?'+new URLSearchParams({left:area,right:second,month:dates[1],basket}),
    work:'./work-time/?'+new URLSearchParams({area,a:dates[0],b:dates[1],basket})};
}

export function yearGap(product,months,area,month) {
  const prices=product?.regions[area];
  const previous=subtractMonths(month,12);
  const now=prices?.[months.indexOf(month)], before=prices?.[months.indexOf(previous)];
  if (!Number.isFinite(now) || !Number.isFinite(before)) return null;
  return {previous,change:Math.round(now*100)-Math.round(before*100)};
}

export function monthsOld(period,today=new Date()) {
  const [year,month]=period.split('-').map(Number);
  return (today.getUTCFullYear()-year)*12+today.getUTCMonth()+1-month;
}
