import {showTimeline} from '../basket-timeline.mjs';
import { chartBasket, comparisonStart } from '../choices.mjs';
import { readBasket, receipt, sharedSubtotal, priceGap, groupPackages } from '../basket.mjs';

const panel = document.getElementById('receipt');
const el = id => panel.querySelector('#rt-' + id);
const left = el('left');
const right = el('right');
const slider = el('month');
const catalogue = el('catalogue');
const keys = el('keys');
const lines = el('items');
const money = new Intl.NumberFormat('en-CA', {style:'currency', currency:'CAD', currencyDisplay:'narrowSymbol'});
const monthFormat = new Intl.DateTimeFormat('en-CA', {month:'short', year:'numeric', timeZone:'UTC'});
const shortMonth = month => monthFormat.format(new Date(month + '-15T12:00:00Z'));
const shortArea = code => ({YT:'WH', NT:'YK'})[code] || code;
const dollars = cents => money.format(cents / 100);
const maxQuantity = 99;

function child(parent, tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  parent.append(node);
  return node;
}

function initialize(data) {
  const {months, coverage, products} = data;
  const byId = new Map(products.map(product => [product.id, product]));
  const presets = new Map([...keys.children].map(key => [key.dataset.product, {...key.dataset}]));
  const defaults = new Map([...presets.values()].filter(key => Number(key.initial) > 0).map(key => [key.product, Number(key.initial)]));
  const params = new URLSearchParams(location.search);
  const quantities = !params.has('basket') ? defaults : params.get('basket') ? readBasket(params.get('basket'), byId) : new Map();
  const state = el('state');
  const basket = quantities ?? defaults;
  const notices = [];
  if (!quantities) notices.push('An item or quantity in the shared basket is unavailable in this edition. Showing the starting basket.');
  const codes = Object.keys(coverage).filter(code => coverage[code].status === 'published');
  const areaName = code => ({YT:'Whitehorse, Yukon', NT:'Yellowknife, Northwest Territories'})[code] || data.groups[code];
  for (const code of codes) {
    for (const select of [left,right]) select.add(new Option(areaName(code),code));
  }
  for (const [select, key, fallback] of [[left,'left','BC'],[right,'right','NS']]) {
    const requested = params.get(key);
    select.value = codes.includes(requested) ? requested : fallback;
    if (requested && !codes.includes(requested)) notices.push('An area in the link has no published monthly series.');
  }
  if (right.value === left.value) right.value = codes.find(code => code !== left.value);
  if (params.has('a') && !months.includes(params.get('a'))) notices.push('The starting month is unavailable. Check the dates in Minutes of work.');
  const selectedMonth = months.indexOf(params.get('month'));
  if (params.has('month') && selectedMonth < 0) notices.push('The requested month is outside this edition. Showing the latest month.');
  slider.max = String(months.length - 1);
  slider.value = String(selectedMonth < 0 ? months.length - 1 : selectedMonth);
  el('first').textContent = shortMonth(months[0]);
  el('last').textContent = shortMonth(months.at(-1));
  const original = months[Number(slider.value)];
  const anchor = comparisonStart(months, original, params.get('a'));
  const through = months.includes(params.get('through')) ? params.get('through') : original;
  let start = months.includes(params.get('from')) ? params.get('from') : (anchor < through ? anchor : through);
  let end = anchor > through ? anchor : through;
  let cataloguePair;

  function packageLabel(product) {
    const preset = presets.get(product.id);
    if (preset) return preset;
    const division = product.name.lastIndexOf(', ');
    return division < 0 ? {label: product.name, unit:'published unit'} :
      {label:product.name.slice(0,division),unit:product.name.slice(division + 2)};
  }

  function changeCount(id, step) {
    const quantity = Math.max(0,Math.min(maxQuantity,(basket.get(id) || 0) + step));
    if (quantity) basket.set(id,quantity); else basket.delete(id);
    update(true);
  }

  const buttons = new Map();
  function refreshKeys() {
    for (const [id, key] of buttons) {
      if (!presets.has(id) && !basket.has(id)) {
        key.wrapper.remove();
        buttons.delete(id);
      }
    }
    for (const id of new Set([...presets.keys(),...basket.keys()])) {
      const product = byId.get(id);
      const {label,unit} = packageLabel(product);
      let key = buttons.get(id);
      if (!key) {
        const wrapper = child(keys,'div');
        wrapper.className='rt-key';
        const add = child(wrapper,'button');
        add.type='button'; add.className='rt-add';
        add.setAttribute('aria-label','Add one ' + product.name);
        child(add,'span','+ ' + label);
        const quantity = child(add,'small');
        const minus = child(wrapper,'button','−');
        minus.type='button'; minus.className='rt-minus';
        minus.setAttribute('aria-label','Remove one ' + product.name);
        add.addEventListener('click',()=>changeCount(id,1));
        minus.addEventListener('click',()=> {
          const removingKey = !presets.has(id) && basket.get(id) === 1;
          changeCount(id,-1);
          if (removingKey) catalogue.focus();
        });
        key = {wrapper, add, minus, quantity};
        buttons.set(id,key);
      }
      const count = basket.get(id) || 0;
      key.add.disabled = count >= maxQuantity;
      key.minus.disabled = count === 0;
      key.quantity.textContent = unit + ' · ×' + count;
    }
    el('ring').disabled = (basket.get(catalogue.value) || 0) >= maxQuantity;
  }
  keys.replaceChildren();
  let paperMotion;
  function update(sync, fromTimeline = false) {
    const index = Number(slider.value);
    const month = months[index];
    const areas = [left.value,right.value];
    for (const [select, other] of [[left,right],[right,left]]) {
      for (const option of select.options) option.disabled = option.value === other.value;
    }
    const pair=areas.join('|')+'|'+month;
    if (pair!==cataloguePair) {
      const priced=groupPackages(catalogue,products,p=>{
        const missing=areas.filter(area=>!Number.isFinite(p.regions[area]?.[index]));
        return missing.length===2 ? 'Neither area' : missing.length ? 'No '+areaName(missing[0])+' price' : '';
      });
      el('stock').textContent=priced+' of '+products.length+' packages have both prices for '+month+'. They appear first.';
      cataloguePair=pair;
    }
    const selected = [...basket.keys()].map(id => byId.get(id));
    const totals = areas.map(area => receipt(basket, byId, area, index));
    const reasons = [];
    const gaps = [];
    lines.replaceChildren();
    for (const product of selected) {
      const {label,unit} = packageLabel(product);
      const count = basket.get(product.id);
      const tr = child(lines,'tr');
      const name = child(tr,'th',label); name.scope='row';
      child(name,'small',count + ' × ' + unit);
      const amounts = totals.map(side => side.lines.get(product.id));
      for (const [i,value] of amounts.entries()) {
        child(tr,'td',value === null ? 'No price' : dollars(value));
        if (value===null) reasons.push(label+' · '+priceGap(product,areas[i],index,months,areaName(areas[i])));
      }
      if (amounts.every(value => value !== null)) gaps.push({label,gap:amounts[1]-amounts[0]});
    }
    if (!selected.length) child(child(lines,'tr'),'td','Your basket is empty.').colSpan = 3;
    for (const [i, side] of ['left','right'].entries()) {
      const code = areas[i];
      const abbr = el('area-' + side);
      abbr.title = areaName(code); abbr.textContent = shortArea(code);
      const total = totals[i].total;
      el('total-' + side).textContent = total === null ? 'Incomplete' : dollars(total);
    }
    el('slip-date').dateTime = month;
    el('slip-date').textContent = shortMonth(month);
    const first=comparisonStart(months,month,params.get('a'));
    const contents=[...basket].map(([id,q])=>id+':'+q).join(',');
    const work=new URLSearchParams({area:left.value,right:right.value,a:first,b:month,basket:contents});
    if (params.get('basis')==='average') work.set('basis','average');
    document.getElementById('rt-work').href='../work-time/?'+work;
    document.getElementById('rt-work').hidden=!basket.size;
    document.getElementById('rt-chart').href=chartBasket(basket,areas,first,month);
    el('display').textContent = shortMonth(month);
    slider.setAttribute('aria-valuetext',shortMonth(month));
    el('prev').disabled = index === 0; el('next').disabled = index === months.length - 1;
    el('receipt-note').textContent = areas.map(code => shortArea(code) + ' · ' + areaName(code)).join(' / ');
    refreshKeys();

    if (!selected.length) {
      el('delta').textContent = 'Add a staple to begin';
      el('driver').textContent = 'Both areas use the same shopping list.';
    } else if (reasons.length) {
      const same = sharedSubtotal(...totals);
      el('delta').textContent='Full comparison incomplete';
      el('driver').textContent=(same
        ? 'Subtotal for '+same.count+' of '+selected.length+' products priced in both · '+
          shortArea(areas[0])+' '+dollars(same.a)+' / '+shortArea(areas[1])+' '+dollars(same.b)+'. '
        : 'No selected product has both prices. ')+reasons.join(' ');
    } else {
      const gap = totals[1].total - totals[0].total;
      el('delta').textContent = gap ? dollars(Math.abs(gap)) + ' more in ' + areaName(gap > 0 ? right.value : left.value) : 'Same total in both areas';
      const largest = Math.max(...gaps.map(row => Math.abs(row.gap)));
      const drivers = gaps.filter(row => Math.abs(row.gap) === largest);
      el('driver').textContent = largest ? 'Largest line difference · ' + drivers.map(row => row.label + ' costs ' + dollars(largest) + ' more in ' + shortArea(areas[row.gap>0?1:0])).join(' · ') + '.' : 'All selected lines have the same price in both areas.';
    }
    if (month < start) start = month;
    if (month > end) end = month;
    if (!fromTimeline) {
      showTimeline(document.getElementById('basket-timeline'), {
        data, items:basket, areas, start, end, month, basis:params.get('basis'),
        onMonth: picked => { slider.value = String(months.indexOf(picked)); update(true, true); }
      });
    }
    if (sync) {
      state.textContent = '';
      const sharing = new URLSearchParams({left:left.value, right:right.value, month, basket:contents});
      if (months.includes(params.get('a'))) sharing.set('a',first);
      sharing.set('from',start);
      sharing.set('through',end);
      if (work.has('basis')) sharing.set('basis','average');
      history.replaceState(null,'','?'+sharing);
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches && typeof panel.animate === 'function') {
        paperMotion?.cancel();
        paperMotion = panel.querySelector('.rt-paper').animate([{transform:'translateY(-3px) scaleY(.996)'},{transform:'translateY(1px)'},{transform:'none'}],{duration:200,easing:'ease-out'});
      }
    }
  }
  for (const select of [left,right]) select.addEventListener('change',()=>update(true));
  catalogue.addEventListener('change',refreshKeys);
  el('ring').addEventListener('click',()=>changeCount(catalogue.value,1));
  slider.addEventListener('input',()=>update(true));
  el('prev').addEventListener('click',()=>{slider.stepDown();update(true);});
  el('next').addEventListener('click',()=>{slider.stepUp();update(true);});
  update(false);
  state.textContent=notices.join(' ');
  el('controls').hidden = false;
  if (location.hash === '#basket-timeline') document.getElementById('basket-timeline').scrollIntoView();
}

el('state').hidden = false;
try {
  const response = await fetch('../snapshot.json');
  if (!response.ok) throw new Error('Monthly data unavailable');
  initialize(await response.json());
} catch {
  el('state').textContent = 'The interactive prices could not load. The printed receipt shows the starting basket from this edition. Reload to try again.';
}
