import {receipt} from '../basket.mjs';

export {readBasket} from '../basket.mjs';

export function calculate(items, products, area, index, wage) {
  const {lines, total} = receipt(items, products, area, index);
  const time = total !== null && items.size && Number.isFinite(wage) && wage >= .01 ? total * .6 / wage : null;
  return {lines, total, time, wage};
}

// A missing wage can prevent an estimate of time, but the bill still stands.
export function compareMonths(a,b,bill,second,own=false) {
  if(a.total===null||b.total===null)return {
    headline:'Basket incomplete',
    detail:'A price is missing. Change the month or remove the missing item.'
  };
  const cents=b.total-a.total;
  const cash=new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD'}).format(Math.abs(cents)/100);
  const cost=cents===0?'Same price':cash+(cents>0?' more':' less');
  const priceTitle=cost+' in '+second;
  if(a.time===null||b.time===null)return {
    headline:bill?priceTitle:'Hourly pay needed',
    detail:own?'Enter both hourly rates.':'A matching wage is missing. Try another month or your own rates.'
  };
  const gap=b.time-a.time;
  const duration=gap===0?'Same work time':Math.abs(gap)<.05?'Under 0.05 min difference':Math.abs(gap).toFixed(1)+' min'+(gap>0?' more':' less');
  const timeChange=gap===0?duration:'Work time '+(gap>0?'up ':'down ')+
    (Math.abs(gap)<.05?'under 0.05':Math.abs(gap).toFixed(1))+' min';
  const wageDelta=(b.wage/a.wage-1)*100;
  const rate=wageDelta===0?'Same hourly pay':'Hourly pay '+(wageDelta>0?'up ':'down ')+
    (Math.abs(wageDelta)<.05?'under 0.05':Math.abs(wageDelta).toFixed(1))+'%';
  return {headline:bill?priceTitle:duration+' in '+second,detail:(bill?timeChange:cost+' at checkout')+' · '+rate};
}
