import {element, get, setOptions} from './series.mjs';
import {factors, reference, compareOffer, money, difference, explain, transfer} from './flyer.mjs';
import {priceWindow, showHistory} from './price-history.mjs';

const drafts = new Map();
export const removeOffers = id => drafts.delete(id);

function button(text, action) {
  const control = element('button',text);
  control.type='button';
  control.addEventListener('click',action);
  return control;
}

function editor(ref,draft,onChange,history) {
  const row = element('div');
  const fields = element('div');
  fields.className = 'shelf-fields';
  const result = element('output');
  const trend = element('div');
  trend.className='check-history';
  const send = button('Send my offer + average',()=>{
    const {offer} = compareOffer(ref.base,draft);
    if (offer) result.textContent = transfer(ref,offer) || result.textContent;
  });
  function update() {
    const answer = compareOffer(ref.base,draft);
    result.textContent = explain(answer,'for '+ref.base.quantity+' '+(ref.base.unit==='each' ? 'items' : ref.base.unit));
    send.disabled = !answer.offer;
    if (answer.offer) showHistory(trend,history,ref.base,answer.offer,true);
    else trend.replaceChildren();
  }
  for (const [key,title] of [['price','Price (CAD)'],['quantity','Size'],['unit','Unit']]) {
    const label = element('label',title);
    const input = element(key==='unit' ? 'select' : 'input');
    if (key==='unit') setOptions(input,Object.keys(factors).map(value=>[value,value]),draft.unit);
    else {
      input.inputMode='decimal';
      input.autocomplete='off';
      input.maxLength=16;
      input.value=draft[key];
    }
    input.addEventListener('input',()=>{
      draft[key]=input.value;
      update();
      onChange();
    });
    label.append(input);
    fields.append(label);
  }
  fields.append(send);
  row.append(fields,result,trend);
  update();
  return row;
}

export function renderFlyer(products,basket,areas,groups,month,index,months) {
  const select = get('flyer-area');
  setOptions(select,areas.map(code=>[code,groups[code]+' · '+month]),select.value);
  select.disabled = !areas.length;
  select.onchange = ()=>renderFlyer(products,basket,areas,groups,month,index,months);
  const area = select.value;
  const lines = get('flyer-lines');
  lines.replaceChildren();
  const entries = [];
  function summarize() {
    let published=0n, equivalent=0n;
    const ranked=[];
    for (const {ref,offers,count} of entries) {
      const best = offers.map(offer=>compareOffer(ref.base,offer)).filter(r=>r.offer)
        .sort((a,b)=>Number(a.delta-b.delta))[0];
      if (!best) continue;
      published += (best.equivalent-best.delta)*count;
      equivalent += best.equivalent*count;
      ranked.push({name:ref.product+' ('+ref.base.quantity+' '+ref.base.unit+')',count,delta:best.delta*count,price:best.equivalent});
    }
    get('flyer-total').textContent = !area ? 'Select a chart area and valid months.' :
      ranked.length+' of '+products.length+' products matched · '+groups[area]+' · '+month+
      (ranked.length ? ' · '+money(equivalent)+' equivalent vs '+money(published)+' published · '+difference(equivalent-published)+'.' : '');
    get('flyer-ranking').replaceChildren(...ranked.sort((a,b)=>Number(a.delta-b.delta))
      .map(row=>element('li',row.name+' · '+row.count+' × '+money(row.price)+' · '+difference(row.delta))));
  }
  if (area) for (const product of products) {
    const price=product.regions[area]?.[index];
    const ref=reference(product,groups[area],month,price);
    const group=element('fieldset');
    group.append(element('legend',product.name+' · '+(ref ? '$'+ref.base.price : 'excluded')));
    lines.append(group);
    if (!ref) {
      group.append(element('p',Number.isFinite(price) ? 'No comparable package unit.' : 'No published price in this area and month.'));
      continue;
    }
    const offers = drafts.get(product.id) || [];
    drafts.set(product.id,offers);
    entries.push({ref,offers,count:BigInt(basket.get(product.id))});
    const actions = element('div');
    actions.className='quick';
    const history=priceWindow(months,product.regions[area],month);
    function appendOffer(offer) {
      const input=editor(ref,offer,summarize,history);
      input.append(button('Remove offer',()=>{
        offers.splice(offers.indexOf(offer),1);
        input.remove();
        summarize();
        add.focus();
      }));
      group.insertBefore(input,actions);
      return input;
    }
    const add = button('Add another size',()=>{
      const draft={price:'',quantity:ref.base.quantity,unit:ref.base.unit};
      offers.push(draft);
      appendOffer(draft).querySelector('input').focus();
    });
    const message=element('output');
    actions.append(add,button('Open with average only',()=>{message.textContent=transfer(ref) || '';}),message);
    group.append(actions);
    if (!offers.length) offers.push({price:'',quantity:ref.base.quantity,unit:ref.base.unit});
    offers.forEach(appendOffer);
  }
  summarize();
}
