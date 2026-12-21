import {compareOffer, money} from './flyer.mjs';
import {element, subtractMonths} from './series.mjs';

const label = new Intl.DateTimeFormat('en-CA',{month:'short',year:'numeric',timeZone:'UTC'});
export const dateLabel = month => label.format(new Date(month+'-01T00:00:00Z'));

// Exactly 12 calendar months, including the selected one. A sparse series
// must never reach farther back to make up for missing prices.
export function priceWindow(months, prices, end) {
  return Array.from({length:12}, (_,i)=>{
    const month = subtractMonths(end,11-i);
    return [month, prices?.[months.indexOf(month)] ?? null];
  });
}

// Compare in cents for the package on the shopper's label. Reuse the same
// conversion and validation rules that power the single-month shelf check.
export function priceHistory(history, base, offer) {
  const rows=[];
  let cost;
  for (const [month,price] of history) {
    if (!Number.isFinite(price)) {
      rows.push({month});
      continue;
    }
    const answer=compareOffer({...base,price:price.toFixed(2)},offer);
    if (answer.error) return {error:answer.error};
    cost=answer.cost;
    rows.push({month,value:answer.benchmark});
  }
  const available=rows.filter(r=>r.value!==undefined);
  if (!available.length) return {error:'No monthly averages were published here in these 12 months. Try another area or date.'};
  const prices=available.map(r=>r.value).sort((a,b)=>Number(a-b));
  const counts = cost===undefined ? {} : {
    lower:prices.filter(value=>value<cost).length,
    equal:prices.filter(value=>value===cost).length,
    higher:prices.filter(value=>value>cost).length,
  };
  return {rows,cost,count:available.length,low:prices[0],high:prices.at(-1),...counts};
}

export function showHistory(target, history, base, offer, compact=false, productName='') {
  const result=priceHistory(history,base,offer);
  // Keep the table open while the shopper edits a size through an empty field.
  const open=target.querySelector('details')?.open ?? target.hasAttribute('data-history-expanded');
  target.toggleAttribute('data-history-expanded',open);
  target.replaceChildren();
  if (result.error) {
    target.append(element('p',result.error));
    return result;
  }
  const {rows,cost,count,low,high,lower,equal,higher}=result;
  const latest=rows.at(-1);
  const months=dateLabel(rows[0].month)+' to '+dateLabel(latest.month);
  const item=productName.endsWith(' dozen')?'egg':productName==='Tea (20 bags)'?'tea bag':'item';
  const size=offer.quantity+' '+(offer.unit==='each' ? item+(Number(offer.quantity)===1?'':'s') : offer.unit);
  const lead=element('div');
  lead.setAttribute('role','status');
  const published=latest.value!==undefined;
  const month=dateLabel(latest.month);
  let headline=published?month+' average for '+size+' · '+money(latest.value):'No average for '+month;
  if (cost!==undefined && published) {
    const delta=cost-latest.value;
    const change=delta===0n?'matches':delta<0n?'is '+money(-delta)+' below':'is '+money(delta)+' above';
    headline='Your price '+change+' the '+month+' average of '+money(latest.value)+'.';
  }
  if (!compact) lead.append(element('strong',headline));
  if (cost!==undefined && count>1) {
    const comparisons=lower+' of '+count+' monthly averages '+(lower===1?'was':'were')+' lower than your '+money(cost)+' for '+size+'.';
    lead.append(element('p',comparisons+' '+higher+' higher · '+equal+' tied.'));
  }
  function when(value) {
    const dates=rows.filter(row=>row.value===value).map(row=>dateLabel(row.month));
    return dates.length===1 ? dates[0] : dates.length+' months';
  }
  const range=low===high ? money(low)+' for '+size+' in '+when(low) :
    'Low '+money(low)+' ('+when(low)+') · High '+money(high)+' ('+when(high)+')';
  lead.append(element('p',range));
  if (count<12) lead.append(element('p',count+' of 12 months published. Missing months are excluded.'));
  target.append(lead);
  const detail=element('details');
  detail.open=Boolean(open);
  detail.append(element('summary','See monthly prices · '+months));
  const list=element('ol');
  list.setAttribute('aria-label','Monthly averages scaled to '+size);
  for (const {month,value} of rows) {
    const cell=element('li');
    cell.append(element('span',dateLabel(month)),element('b',value===undefined?'No price':money(value)));
    if (value!==undefined) {
      if (cost!==undefined) {
        cell.dataset.side=value<cost?'below':value>cost?'above':'match';
        cell.append(element('small',value<cost?'Below yours':value>cost?'Above yours':'Same price'));
      } else if (value===low && low!==high) cell.append(element('small','Lowest'));
    }
    list.append(cell);
  }
  detail.append(list,element('small','Statistics Canada monthly averages scaled to your package and rounded to cents. Brands and grades vary. These figures cannot predict your local store’s price.'));
  target.append(detail);
  return result;
}
