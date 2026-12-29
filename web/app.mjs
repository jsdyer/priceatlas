import {historicalReceipt} from './yesterdaysgroceries/connections.mjs';
import {mealPackage} from './mealreceipt/model.mjs';
import {renderMarketList} from './market-list.mjs';
import {renderMovers} from './market-year.mjs';
import {setupMarket, refreshTools, moveNotice} from './market.mjs';
import {showTimeline} from './basket-timeline.mjs';
import {searchProducts} from './product-search.mjs';
import {renderPriceCheck} from './price-check.mjs';
import {focusArea, monthsOld, onwardLinks, receiptPair, yearGap} from './choices.mjs';
import {renderFlyer, removeOffers} from './flyer-basket.mjs';
import { annualChanges } from './year-change.mjs';
import { showMonth } from './month-view.mjs';
import { openCheckout } from './checkout.mjs';
import { historySpan, observationRange, sharedIndexes } from './coverage.mjs';
import { basketTotal, readBasket } from './basket.mjs';
import { createChart, createTable, csvDownload, element, get, setOptions, subtractMonths } from './series.mjs';

const fields = Object.fromEntries(['search', 'product', 'unit', 'from', 'through'].map(id => [id, get(id)]));
let areaBoxes = [];
let basketOrder = [];
const days = [...document.querySelectorAll('[data-months]')];
let inspectedMonth = new URLSearchParams(location.search).get('month');
const chart = createChart(month => {
  inspectedMonth = month;
  const url = new URL(location.href);
  url.searchParams.set('month', month);
  renderYear();
  history.replaceState(null, '', url);
});
const table = createTable();
const currency = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' });
const fmt = value => currency.format(value);
const validMonth = value => /^\d{4}-(0[1-9]|1[0-2])$/.test(value ?? '');
let geographyCodes = [];
const allowedUnits = ['package', 'standard', 'index'];
let data;
let exportData;
const basket = new Map();
let basketExport = [];
moveNotice();

function showStatus(message, isError = false) {
  const status = get('status');
  status.textContent = message;
  status.hidden = !message;
  status.classList.toggle('error', isError);
}

function setupAreas(requested) {
  geographyCodes = Object.keys(data.groups);
  // Preserve the two named receipt columns when restoring a shared basket.
  if (basket.size && requested?.length === 2) basketOrder = requested;
  const checked = requested?.length ? requested : ['CA', 'BC', 'NS'];
  get('areas').replaceChildren(...geographyCodes.map(code => {
    const label = element('label');
    const box = element('input');
    box.type = 'checkbox';
    box.name = 'area';
    box.value = code;
    box.disabled = data.coverage[code].status !== 'published';
    box.checked = !box.disabled && checked.includes(code);
    box.addEventListener('change', render);
    label.append(box, element('span', data.groups[code] + (box.disabled ? ' · not published' : '')));
    return label;
  }));
  areaBoxes = [...get('areas').querySelectorAll('input')];
  const published = areaBoxes.filter(box => !box.disabled).map(box => box.value);
  setOptions(get('year-area'), published.map(code=>[code,data.groups[code]]),published[0]);
  const starting = published.filter(code => ['CA', 'BC', 'NS'].includes(code));
  const choices = [[starting.join(','), starting.map(code => data.groups[code]).join(' / ')]];
  for (const code of published) {
    const areas = code === 'CA' ? ['CA'] : ['CA', code];
    choices.push([areas.join(','), code === 'CA' ? 'Canada only' : 'Canada / ' + data.groups[code]]);
  }
  setOptions(get('comparison'), [...choices, ['custom', 'Custom areas']], starting.join(','));
  get('area-coverage').replaceChildren(...geographyCodes.map(code => {
    const area = data.coverage[code];
    const row = element('tr');
    const name = element('th', data.groups[code]);
    name.scope = 'row';
    row.append(name, element('td', area.first ? area.first + ' to ' + area.last : 'No comparable monthly series'),
      element('td', String(area.products)), element('td', area.scope === 'city' ? 'City only; not the entire territory' : area.status === 'published' ? 'Published area average' : code === 'NU' ? 'Separate Nunavut food-price survey linked below' : 'Not published in this source edition'));
    return row;
  }));
}

function mealLink(product,areas,month) {
  const link = get('meal-link');
  const area = focusArea(areas);
  const value = product?.regions[area]?.[data.months.indexOf(month)];
  link.hidden = !Number.isFinite(value) || !mealPackage(product);
  if (link.hidden) return;
  link.href = './mealreceipt/?'+new URLSearchParams({product:product.id,area,month});
  link.textContent = 'Price a meal · '+data.groups[area];
}

function renderOverview(product, areas) {
  const guides = data.price_guides?.[product.id] ?? {};
  const regional = areas.filter(code => code !== 'CA');
  const code = regional.length === 1 && guides[regional[0]] ? regional[0] : 'CA';
  const guide = get('price-guide');
  guide.hidden = !guides[code];
  if (guides[code]) {
    guide.href = './' + guides[code];
    guide.textContent = 'Read the shopping guide for ' + data.coverage[code].source_name;
  }
  const latest = data.months.length - 1;
  get('overview-product').textContent = product.name;
  get('overview-values').replaceChildren(...areas.map(code => {
    const panel = element('div');
    const value = product.regions[code][latest];
    panel.append(element('dt', data.groups[code]), element('dd', Number.isFinite(value) ? fmt(value) : 'Not published'));
    return panel;
  }));
  get('snapshot').textContent = 'Published month ' + data.months[latest] + ' · Built ' + data.built.slice(0, 10) + ' UTC';
  get('product-coverage').replaceChildren(...areas.map(code => {
    const range = observationRange(product, code, data.months);
    return element('li', data.groups[code] + ': ' + (range.count
      ? range.first + ' to ' + range.last + ' (' + range.count + ' observed months)'
      : 'This product is not published for this area.'));
  }));
}

function setupProducts(selected) {
  const options = searchProducts(data.products, fields.search.value)
    .map(product => [product.id, product.name]);
  setOptions(fields.product, options, selected);
  fields.product.disabled = !options.length;
}

function choosePack(id) {
  fields.search.value='';
  setupProducts(id);
  render();
  const selected=get('size-options').querySelector('[aria-pressed="true"]');
  if (selected) selected.focus();
}

function range(months) {
  const last = data.months.at(-1);
  const target = months ? subtractMonths(last, months - 1) : data.months[0];
  fields.from.value = target < data.months[0] ? data.months[0] : target;
  fields.through.value = last;
}

function updateRangeButtons() {
  days.forEach(button => {
    const months = Number(button.dataset.months);
    const last = data.months.at(-1);
    const first = months ? subtractMonths(last, months - 1) : data.months[0];
    button.setAttribute('aria-pressed', String(fields.through.value === last && fields.from.value === first));
  });
}

const shortMonth = new Intl.DateTimeFormat('en-CA', {month:'short', year:'numeric', timeZone:'UTC'});
function dateLabel(first, last) {
  const label = month => shortMonth.format(new Date(month + '-01T00:00:00Z'));
  return first === last ? label(first) : label(first) + ' – ' + label(last);
}

let previousView = null;
let availableSpan = null;

// Remember the dates independently of the places. Changing areas can change
// the available span, but should never discard the visitor's bookmarked dates.
function rememberDates() {
  const first=fields.from.value, last=fields.through.value;
  if (!previousView && data.months.includes(first) && data.months.includes(last) && first<=last) {
    previousView={first,last,month:inspectedMonth};
  }
}

function updateHistory(product, areas, min, max, covered, badRange) {
  availableSpan = historySpan(product, areas, data.months);
  const back=get('back-history');
  back.hidden=!previousView || (previousView.first===min && previousView.last===max);
  if (!back.hidden) back.textContent='Back to '+dateLabel(previousView.first,previousView.last);
  get('history-range').hidden = !availableSpan && back.hidden;
  const recover=get('recover-history'), fullButton=get('full-history');
  recover.hidden=fullButton.hidden=true;
  get('history-span').textContent='';
  if (!availableSpan) return;
  const {first,last}=availableSpan;
  const full=min===first && max===last;
  const dates=dateLabel(first,last);
  const action=first===last ? 'See the only published month' : 'Show full history';
  const button=!covered && min!==max && !badRange ? recover : fullButton;
  button.hidden=full || (!back.hidden && previousView.first===first && previousView.last===last);
  button.textContent=action+' · '+dates;
  get('history-span').textContent=full ? 'All available dates · '+dates : '';
}

function openFullHistory() {
  if (!availableSpan) return;
  rememberDates();
  fields.from.value=availableSpan.first;
  fields.through.value=availableSpan.last;
  render();
  if (!get('plot').hidden) get('chart-title').focus();
}
get('full-history').onclick=openFullHistory;
get('recover-history').onclick=openFullHistory;
get('back-history').onclick=()=>{
  if (!previousView) return;
  fields.from.value=previousView.first;
  fields.through.value=previousView.last;
  inspectedMonth=previousView.month;
  previousView=null;
  render();
  if (!get('plot').hidden) get('chart-title').focus();
  else get('comparison').focus();
};

let yearArea = new URLSearchParams(location.search).get('yearArea');
let selectionKey;
let lastYearKey;
function renderYear() {
  const area = get('year-area').value;
  const key = area + inspectedMonth;
  if (key === lastYearKey) return;
  lastYearKey = key;
  const {previous,rows,higher,lower,same} = annualChanges(data,area,inspectedMonth);
  const period = dateLabel(previous,previous)+' to '+dateLabel(inspectedMonth,inspectedMonth);
  get('year-total').textContent = data.groups[area]+' · '+period+' · '+(rows.length ?
    lower.length+' cheaper, '+higher.length+' more expensive and '+same+' unchanged. Prices available for '+rows.length+' of '+data.products.length+' products in both months.' :
    'No products have prices in both months here. Try another area or inspect a later month.');
  get('year-more').hidden = !rows.length;
  renderMovers(rows, item => {
    rememberDates();
    fields.search.value='';
    setupProducts(item.id);
    fields.unit.value='package';
    if (!areaBoxes.some(box=>box.checked && box.value===area)) {
      for (const box of areaBoxes) box.checked=!box.disabled && (box.value===area || box.value==='CA');
    }
    yearArea=area;
    selectionKey=areaBoxes.filter(box=>box.checked).map(box=>box.value).join(',');
    setView(previous,inspectedMonth,true);
    history.replaceState(null,'','#plot');
    get('plot').scrollIntoView({block:'start'});
  }, data.products);
  const query=new URLSearchParams({areas:area,from:rows.length?previous:inspectedMonth,through:inspectedMonth,
    month:inspectedMonth,yearArea:area});
  if (rows.length) query.set('product',rows[0].id);
  get('year-share').href='./?'+query+'#year-changes';
}
get('year-area').addEventListener('change',()=>{
  yearArea=get('year-area').value;
  const url=new URL(location.href);
  url.searchParams.set('yearArea',yearArea);
  history.replaceState(null,'',url);
  renderYear();
});

function describeOptions(areas, indexes, badRange) {
  // Describe exact common months, including gaps inside an area's published range.
  const choices = new Map(data.products.map(row=>[row.id,row]));
  let complete=0;
  for (const option of fields.product.options) {
    const row=choices.get(option.value);
    const shared=areas.length && !badRange ? sharedIndexes(row,areas,indexes).length : 0;
    if (shared && shared===indexes.length) complete++;
    option.textContent=row.name+(!areas.length || badRange ? '' : !shared ? ' · No shared month' :
      shared<indexes.length ? ' · '+shared+'/'+indexes.length+' months' : '');
  }
  get('product-stock').textContent=areas.length && !badRange ?
    complete+' of '+fields.product.options.length+' listed products have prices in every selected area '+
    (indexes.length === 1 ? 'this month.' : 'for all '+indexes.length+' selected months.')+
    ' The menu flags partial or missing coverage.' : 'Choose areas and dates to see coverage.';
}

// Search always quotes the named package, even if the chart uses an index or unit prices.
function matchPrices() {
  const area = focusArea(areaBoxes.filter(box => box.checked).map(box => box.value));
  const i = data.months.indexOf(inspectedMonth);
  if (!area || i < 0 || fields.from.value > inspectedMonth || fields.through.value < inspectedMonth ||
      !validMonth(fields.from.value) || !validMonth(fields.through.value)) return;
  return {
    label: data.groups[area] + ' · ' + dateLabel(inspectedMonth, inspectedMonth) + ' · CAD',
    price(id) {
      const value = data.products.find(row => row.id === id)?.regions[area]?.[i];
      return Number.isFinite(value) ? fmt(value) : null;
    }
  };
}

function render({sameProduct = false} = {}) {
  const product = data.products.find(row => row.id === fields.product.value);
  const areas = areaBoxes.filter(box => box.checked).map(box => box.value);
  const compare = get('comparison');
  const areaKey = areas.join(',');
  compare.value = [...compare.options].some(option => option.value === areaKey) ? areaKey : 'custom';
  const min = fields.from.value;
  const max = fields.through.value;
  const badRange = !validMonth(min) || !validMonth(max) || min > max ||
    min < data.months[0] || max > data.months.at(-1);
  const indexes = data.months.map((_, n) => n).filter(n => data.months[n] >= min && data.months[n] <= max);
  describeOptions(areas, indexes, badRange);
  // Narrowing the matches without changing the selected item leaves the chart and basket intact.
  if (sameProduct && product) return;
  renderPriceCheck(data,product,areas,badRange?null:max,choosePack);
  refreshTools(areas, product, badRange);
  const archive = historicalReceipt(product?.id);
  get('archive-link').href = archive?.href ?? './yesterdaysgroceries/';
  get('archive-link').textContent = archive?.label ?? 'Historical receipts';
  get('meal-link').hidden=true;
  get('work-link').hidden=true;
  get('year-link').hidden=get('year-changes').hidden=badRange;
  if (!badRange) {
    if (!indexes.some(i=>data.months[i]===inspectedMonth)) inspectedMonth=max;
    if (selectionKey!==undefined && selectionKey!==areaKey) yearArea=null;
    selectionKey=areaKey;
    const local=areas.filter(code=>code!=='CA');
    const preferred=data.coverage[yearArea]?.status==='published'?yearArea:local.length===1?local[0]:areas[0];
    const menu=get('year-area');
    if (preferred && menu.value!==preferred) menu.value=preferred;
    renderYear();
  }
  const covered = product && indexes.some(index => areas.some(code => Number.isFinite(product.regions[code][index])));
  updateHistory(product, areas, min, max, covered, badRange);
  updateRangeButtons();
  renderBasket();
  if (product) renderOverview(product, areas);
  else { get('overview-product').textContent = 'Choose a matching product'; get('price-guide').hidden = true; get('overview-values').replaceChildren(); get('product-coverage').replaceChildren(); }
  fields.unit.querySelector('[value="standard"]').disabled = !product?.unit;
  if (fields.unit.value === 'standard' && !product?.unit) fields.unit.value = 'package';
  const single = indexes.length === 1 && !badRange;
  // An index has no change to show at its baseline. Keep the table and
  // export in the same dollar units as the ranking.
  const indexOption = fields.unit.querySelector('[value="index"]');
  indexOption.disabled = single;
  indexOption.textContent = single ? 'Index needs multiple months' : 'Indexed to 100';
  if (single && fields.unit.value === 'index') fields.unit.value = 'package';
  if (!product || !areas.length || badRange || (!covered && !single)) {
    get('plot').hidden = true;
    get('price-breakdown').hidden = true;
    get('export').disabled = true;
    showStatus(!product ? fields.search.value ? 'No products match that search. Try a product without its size, such as milk.' : 'This link refers to a product we can’t find. Choose a product above.' : !areas.length ? 'Select at least one area.'
      : badRange ? 'Choose months in order from ' + data.months[0] + ' through ' + data.months.at(-1) + '.' : 'No observations for these areas and months.');
    return;
  }
  const unit = fields.unit.value;
  const shared = sharedIndexes(product, areas, indexes);
  if (unit === 'index' && !shared.length) {
    get('plot').hidden = true;
    get('price-breakdown').hidden = true;
    get('export').disabled = true;
    showStatus('No shared observation month to use as an index baseline. Choose another date range or area.');
    return;
  }
  get('plot').hidden = false;
  get('price-breakdown').hidden = false;
  get('export').disabled = false;
  const absent = areas.filter(code => !indexes.some(index => Number.isFinite(product.regions[code][index])));
  showStatus(!single && absent.length ? 'No published prices in this selection for ' + absent.map(code => data.groups[code]).join(', ') + '. Their rows remain missing in the table and CSV.' : '');
  const dates = indexes.map(index => data.months[index]);
  const format = unit === 'index' ? value => value.toFixed(1) : fmt;
  const tracks = areas.map(code => {
    const source = product.regions[code];
    const raw = indexes.map(index => source[index]);
    const divisor = unit === 'index' ? source[shared[0]] / 100
      : unit === 'standard' ? product.unit.quantity : 1;
    return {
      label: data.groups[code], vector: product.vectors[code], raw,
      values: raw.map(price => price === null ? null : price / divisor),
      change: shared.length > 1 ? 100 * (source[shared.at(-1)] / source[shared[0]] - 1) : null,
    };
  });
  if (!dates.includes(inspectedMonth)) inspectedMonth = dates.at(-1);
  get('single-month').hidden = !single;
  get('history-view').hidden = single;
  if (single) {
    const end = indexes[0];
    const available = areas.some(code => product.regions[code].slice(Math.max(0, end - 11), end + 1).some(Number.isFinite));
    showMonth(tracks, data.months, end, available);
    mealLink(product,areas,inspectedMonth);
  } else {
    get('compare-month').textContent = unit === 'index' ? 'Compare package prices this month' : 'Compare this month by area';
    const area=focusArea(areas);
    chart({ dates, tracks, format, breakGaps: true, inspectedMonth, onRead:month=>{
      mealLink(product,areas,month);
      get('inspect-before').disabled = month === dates[0];
      get('inspect-after').disabled = month === dates.at(-1);
      get('share-feedback').replaceChildren();
      get('chart-date').textContent=(unit==='index'?'Index':'Average prices')+' · '+dateLabel(month,month);
      const delta=yearGap(product,data.months,area,month);
      const insight=get('annual-gap');
      insight.hidden=!delta || unit!=='package';
      if (!insight.hidden) {
        const trend = delta.change===0 ? 'the same price as' :
          fmt(Math.abs(delta.change)/100)+(delta.change>0?' more than':' less than');
        insight.textContent=data.groups[area]+' averaged '+trend+' in '+dateLabel(delta.previous,delta.previous)+'.';
      }
    } });
  }
  get('chart-title').textContent = product.name;
  const unitLabel = unit === 'index' ? 'Index · ' + data.months[shared[0]] + ' = 100'
    : unit === 'standard' ? 'CAD per ' + product.unit.unit : 'CAD per published package or price unit';
  const comparison = shared.length > 1 ? ' · '+dateLabel(data.months[shared[0]],data.months[shared.at(-1)]) : '';
  get('chart-description').textContent = single
    ? unitLabel + ' · Monthly averages from lowest to highest'
    : (unit==='package'?'CAD for this size':unitLabel) + comparison;
  const changes = get('changes');
  changes.hidden = shared.length < 2;
  changes.replaceChildren(...tracks.map(track => {
    const panel = element('div');
    const change = track.change;
    panel.append(element('dt', track.label), element('dd', Number.isFinite(change)
      ? (change > 0 ? '+' : '') + change.toFixed(1) + '%' : '—'));
    return panel;
  }));
  table(['Month', ...tracks.map(track => track.label)], dates.map((date, n) => [
    date, ...tracks.map(track => Number.isFinite(track.values[n]) ? format(track.values[n]) : '—'),
  ]));
  exportData = {
    headings: ['month', 'product', 'area', 'StatCan vector', 'published price (CAD)', 'chart value', 'chart unit'],
    rows: dates.flatMap((date, n) => tracks.map(track => [
      date, product.name, track.label, track.vector, track.raw[n],
      Number.isFinite(track.values[n]) ? Number(track.values[n].toFixed(6)) : null,
      unitLabel,
    ])),
  };
  const query = new URLSearchParams({ product: product.id, areas: areas.join(','), unit, from: min, through: max, month: inspectedMonth });
  const area=focusArea(areas);
  get('flyer-compare').href='./flyer-deals/?'+new URLSearchParams({product:product.id,area,through:max});
  get('flyer-shortcut').href=get('flyer-compare').href;
  get('shrink').href='./shrinkflation/?'+new URLSearchParams({product:product.id,area});
  get('work-link').hidden=false;
  get('work-link').textContent='Minutes of work · '+data.groups[area];
  get('work-link').href='./work-time/?'+new URLSearchParams({product:product.id,area,right:receiptPair(areas).second,a:min,b:max});
  if (yearArea===get('year-area').value) query.set('yearArea',yearArea);
  if (previousView) {
    query.set('backFrom',previousView.first);
    query.set('backThrough',previousView.last);
    if (previousView.month) query.set('backMonth',previousView.month);
  }
  const game = new URLSearchParams(location.search);
  for (const key of ['till', 'shelf']) if (game.has(key)) query.set(key, game.get(key));
  keepTimelineBasket(query);
  history.replaceState(null, '', '?' + query + location.hash);
}


// Ordinary charts keep baskets local. A shared timeline must survive reload
// with the same package IDs and counts, never personal flyer prices.
function keepTimelineBasket(query) {
  if (location.hash !== '#basket-timeline') return;
  if (basket.size) query.set('basket',[...basket].map(([id,count]) => id+':'+count).join(','));
  else query.delete('basket');
  const areas = query.get('areas')?.split(',');
  if (areas?.length === 2 && new Set(basketOrder).size === 2 && basketOrder.every(c=>areas.includes(c))) {
    query.set('areas',basketOrder.join(','));
  }
}

function renderBasket() {
  if (location.hash === '#basket-timeline') {
    const url = new URL(location.href);
    keepTimelineBasket(url.searchParams);
    history.replaceState(null,'',url);
  }
  get('basket-add').disabled = !fields.product.value;
  get('basket-add').textContent = basket.has(fields.product.value) ? 'View in basket' : 'Add to basket';
  get('quick-add').textContent=get('basket-add').textContent;
  get('basket-links').hidden=true;
  get('basket-timeline').hidden=true;
  const section = get('basket');
  section.hidden = basket.size === 0;
  get('return-basket').hidden = section.hidden;
  const count = [...basket.values()].reduce((n, qty) => n + qty, 0);
  get('market-cart').href = basket.size ? '#basket' : '#market-list';
  get('market-cart').hidden = false;
  get('basket-count').textContent = count;
  if (!basket.size) {
    get('basket-items').replaceChildren();
    get('flyer-lines').replaceChildren();
    return renderMarketList({data, basket, refresh:renderBasket});
  }
  const products = data.products.filter(product => basket.has(product.id));
  get('basket-items').replaceChildren(...products.map(product => {
    const row = element('div');
    row.className = 'basket-item';
    row.dataset.product = product.id;
    const name = element('span', product.name);
    const label = element('label', 'Packages');
    const quantity = element('input');
    quantity.type = 'number';
    quantity.min = '1';
    quantity.max = '99';
    quantity.step = '1';
    quantity.value = String(basket.get(product.id));
    quantity.setAttribute('aria-label', 'Packages of ' + product.name);
    quantity.addEventListener('change', () => {
      const value = Number(quantity.value);
      basket.set(product.id, Number.isInteger(value) && value >= 1 && value <= 99 ? value : 1);
      renderBasket();
    });
    label.append(quantity);
    const remove = element('button', 'Remove');
    remove.type = 'button';
    remove.setAttribute('aria-label', 'Remove ' + product.name);
    remove.addEventListener('click', () => { basket.delete(product.id); removeOffers(product.id); renderBasket(); });
    row.append(name, label, remove);
    return row;
  }));
  const areas = areaBoxes.filter(box => box.checked).map(box => box.value);
  const dates = [fields.from.value, fields.through.value];
  const pairOrder = areas.length === 2 && new Set(basketOrder).size === 2 &&
    basketOrder.every(code => areas.includes(code)) ? basketOrder : areas;
  renderMarketList({data, basket, areas:pairOrder, dates, refresh:renderBasket});
  const indexes = dates.map(date => data.months.indexOf(date));
  const valid = areas.length && indexes.every(index => index >= 0) && dates[0] <= dates[1];
  renderFlyer(products, basket, valid ? areas : [], data.groups, dates[1], indexes[1], data.months);
  get('basket-export').disabled = !valid;
  if (!valid) {
    get('basket-status').textContent = 'Select an area and valid From and Through months within the data range.';
    get('basket-totals').replaceChildren();
    basketExport = [];
    return;
  }
  const links=onwardLinks(basket,products,pairOrder,dates);
  if (links) {
    get('basket-links').hidden=false;
    showTimeline(get('basket-timeline'), {data, items:basket, areas:[links.area,links.second],
      start:dates[0], end:dates[1], month:inspectedMonth});
    get('basket-receipt').href=links.receipt;
    get('basket-receipt').textContent='Compare '+dateLabel(dates[1],dates[1])+' receipts · '+data.groups[links.area]+' and '+data.groups[links.second];
    get('basket-work').href=links.work;
    get('basket-work').textContent='Minutes of work for this basket · '+data.groups[links.area];
  }
  const missing = [];
  basketExport = [];
  // A single month has one observation per area and product. Repeating
  // the endpoint in an export would double a spreadsheet subtotal.
  const periods = [...new Set(indexes)];
  const headings=['Area',...periods.map(i=>dateLabel(data.months[i],data.months[i]))];
  if (periods.length>1) headings.push('Change');
  get('basket-head').replaceChildren(...headings.map(name=>{
    const th=element('th',name);
    th.scope='col';
    return th;
  }));
  const rows = areas.map(area => {
    const results = periods.map((index, n) => {
      const result = basketTotal(products, basket, area, index);
      if (result.missing.length) missing.push(data.groups[area] + ' · ' + dates[n] + ': ' + result.missing.join(', '));
      for (const product of products) {
        basketExport.push([dates[n], data.groups[area], product.name, basket.get(product.id),
          product.regions[area]?.[index] ?? null, product.vectors[area]]);
      }
      return result.total;
    });
    const [first, last] = results;
    const change = Number.isFinite(first) && first > 0 && Number.isFinite(last) ? (last / first - 1) * 100 : null;
    const tr = element('tr');
    const th = element('th', data.groups[area]);
    th.scope = 'row';
    tr.append(th, ...results.map(value => element('td', Number.isFinite(value) ? fmt(value) : '—')));
    if (periods.length>1) tr.append(element('td', Number.isFinite(change)
      ? (change > 0 ? '+' : '') + change.toFixed(1) + '%' : '—'));
    return tr;
  });
  get('basket-totals').replaceChildren(...rows);
  get('basket-status').textContent = missing.length ? 'Missing observations — ' + missing.join(' | ') :
    periods.length===1 ? 'All selected items have prices for this month.' : 'All selected items have prices for both months.';
}
get('quick-add').addEventListener('click',()=>get('basket-add').click());
get('basket-add').addEventListener('click', () => {
  const id = fields.product.value;
  if (!data?.products.some(product => product.id === id)) return;
  basket.set(id, basket.get(id) ?? 1);
  renderBasket();
  get('basket-heading').focus({preventScroll:true});
  get('basket-heading').scrollIntoView({block: 'start'});
});
get('basket-export').addEventListener('click', () => csvDownload('price-atlas-basket.csv',
  ['month', 'area', 'product', 'packages', 'published package price (CAD)', 'StatCan vector'], basketExport));

function setView(first, last, focusTitle = false) {
  fields.from.value = first;
  fields.through.value = last;
  inspectedMonth = last;
  render();
  if (focusTitle) get('chart-title').focus();
}

for (const [id, step] of [['previous-month', -1], ['next-month', 1]]) {
  get(id).addEventListener('click', () => {
    const month = data.months[data.months.indexOf(fields.through.value) + step];
    if (month) setView(month, month);
  });
}
get('show-history').addEventListener('click', () => {
  const last = fields.through.value;
  const first = data.months[Math.max(0, data.months.indexOf(last) - 11)];
  setView(first, last, true);
});
get('compare-month').addEventListener('click', () => {
  rememberDates();
  setView(inspectedMonth, inspectedMonth, true);
});

get('comparison').addEventListener('change', event => {
  if (event.target.value === 'custom') {
    render();
    get('pick-areas').click();
    return;
  }
  const areas = event.target.value.split(',');
  areaBoxes.forEach(box => { box.checked = !box.disabled && areas.includes(box.value); });
  render();
});
[fields.product, fields.unit, fields.from, fields.through].forEach(field => field.addEventListener('change', render));
days.forEach(button => button.addEventListener('click', () => { range(Number(button.dataset.months)); render(); }));
get('areas-all').addEventListener('click', () => { areaBoxes.forEach(box => { box.checked = !box.disabled; }); render(); });
get('areas-clear').addEventListener('click', () => { areaBoxes.forEach(box => { box.checked = false; }); render(); });
get('export').addEventListener('click', () => csvDownload('canadian-price-atlas.csv', exportData.headings, exportData.rows));

async function load() {
  get('retry').hidden = true;
  showStatus('Loading monthly averages…');
  try {
    const response = await fetch('./snapshot.json');
    if (!response.ok) throw new Error('Snapshot HTTP ' + response.status);
    data = await response.json();
    if (!data.months?.length || !data.products?.length || !data.groups || !data.coverage) throw new Error('Invalid snapshot');
    get('reference-month').textContent = data.months[0] + ' to ' + data.months.at(-1);
    const period=data.months.at(-1);
    const age=monthsOld(period);
    get('price-age').hidden=age<3;
    get('price-age').textContent='Last available month in this edition · '+dateLabel(period,period)+'. Check your store for current prices.';
    const summary=data.integrity;
    if (summary) {
      if (summary.latestMonth!==period || summary.observedRows+summary.unavailableRows!==summary.sourceRows)
        throw Error('Price snapshot count mismatch');
      const count=n=>n.toLocaleString('en-CA');
      get('price-audit').hidden=false;
      get('audit-totals').textContent='Through '+dateLabel(period,period)+', Statistics Canada supplied '+count(summary.sourceRows)
        +' records for '+count(summary.seriesCount)+' product and area combinations. We matched '+count(summary.observedRows)
        +' prices. The remaining '+count(summary.unavailableRows)+' records had no published price.';
    }
    const query = new URLSearchParams(location.search);
    try {
      openCheckout(data, query);
    } catch {
      get('till-loading').hidden = false;
      get('till-loading').textContent = 'The checkout could not open. Reload to try again or use the monthly receipt.';
    }
    if (query.get('embed') === '1') return;
    const requested=query.get('areas')?.split(',');
    const areas=requested?.filter(code => data.coverage[code]?.status==='published');
    const warnings=[];
    if (query.has('basket')) {
      const incoming=readBasket(query.get('basket'),new Map(data.products.map(p=>[p.id,p])));
      if (!incoming) warnings.push('The shared basket is incomplete or invalid. No packages were added.');
      else for (const [id,qty] of incoming) basket.set(id,qty);
    }
    if (areas?.length !== requested?.length) warnings.push('Some linked areas are unavailable in the monthly table. Check the areas shown.');
    if (['from','through','month'].some(k=>query.has(k) && !data.months.includes(query.get(k))))
      warnings.push('A linked month falls outside this edition. Check the dates shown.');
    get('link-warning').hidden=!warnings.length;
    get('link-warning').textContent=warnings.join(' ');
    setupAreas(areas);
    setupMarket(data, areaBoxes, setupProducts, render, matchPrices);
    const requestedProduct=query.get('product');
    setupProducts(requestedProduct ?? data.products.find(row => row.name === 'Eggs, 1 dozen')?.id);
    if (requestedProduct!==null && fields.product.value!==requestedProduct) fields.product.selectedIndex=-1;
    const unit = query.get('unit');
    if (allowedUnits.includes(unit)) fields.unit.value = unit;
    for (const key of ['from', 'through']) {
      fields[key].min = data.months[0];
      fields[key].max = data.months.at(-1);
    }
    const first=query.get('backFrom'), last=query.get('backThrough'), month=query.get('backMonth');
    previousView=data.months.includes(first) && data.months.includes(last) && first<=last
      ? {first,last,month:data.months.includes(month) && month>=first && month<=last ? month : last} : null;
    range(36);
    for (const key of ['from', 'through']) {
      const month = query.get(key);
      if (validMonth(month) && month >= fields[key].min && month <= fields[key].max) fields[key].value = month;
    }
    get('controls').hidden = false;
    get('product-pickers').hidden = false;
    get('range-presets').hidden = false;
    render();
    const initial = get('opening-observation');
    if (initial) initial.hidden = true;
    if (location.hash === '#basket-timeline' && basket.size) get('basket-timeline').scrollIntoView();
    if (location.hash === '#basket' && basket.size) get('basket-heading').scrollIntoView();
    if (location.hash === '#price-check') get('price-check').scrollIntoView();
    if (location.hash === '#year-changes') get('year-changes').scrollIntoView();
    if (location.hash === '#plot') get('plot').scrollIntoView();
    if (location.hash === '#market-list' || (location.hash === '#basket' && !basket.size)) get('market-list').scrollIntoView();
  } catch (error) {
    get('till-loading').textContent = 'The prices could not load. Reload this page to try again.';
    get('snapshot').textContent = 'Data unavailable';
    showStatus('Could not open the data snapshot. Retry, or use the official source links below.', true);
    get('retry').hidden = false;
  }
}
get('retry').addEventListener('click', load);
load();
