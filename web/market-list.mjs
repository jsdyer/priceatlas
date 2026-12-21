import {receipt, sharedSubtotal} from './basket.mjs';
import {element, get, setOptions} from './series.mjs';

// Match complete published package names. If a historical edition lacks a
// package, omit that starter so its contents stay consistent.
const starters = [
  ['Everyday essentials', ['Apples, per kilogram', 'Bananas, per kilogram', 'Butter, 454 grams',
    'Eggs, 1 dozen', 'Milk, 1 litre', 'White bread, 675 grams']],
  ['Pasta night', ['Dry or fresh pasta, 500 grams', 'Pasta sauce, 650 millilitres',
    'Mushrooms, 227 grams', 'Salad greens, 142 grams']],
  ['Pantry staples', ['White rice, 2 kilograms', 'Dried lentils, 900 grams',
    'Canned tomatoes, 796 millilitres', 'Canned tuna, 170 grams', 'Peanut butter, 1 kilogram']],
];

export function starterLists(products) {
  const byName = new Map(products.map(product => [product.name, product]));
  return starters.map(([name, labels]) => ({name, items:labels.map(label => byName.get(label))}))
    .filter(list => list.items.every(Boolean));
}

export function addMissing(items, basket) {
  for (const item of items) if (!basket.has(item.id)) basket.set(item.id, 1);
}

// A single selected place compares the endpoints, while multiple places
// start with their Through prices. The user can pick any two endpoints.
export function receiptOptions(areas, dates) {
  const local = areas.filter(c => c !== 'CA');
  const order = local.length >= 2 ? [...local, ...areas.filter(c => c === 'CA')] : areas;
  return [...new Set([dates[1], dates[0]])].flatMap(month =>
    order.map(area => ({area, month, key:area + '/' + month})));
}

export function makeSlip(data, basket, columns) {
  const byId = new Map(data.products.map(p => [p.id, p]));
  const sides = columns.map(({area, month}) => receipt(basket, byId, area, data.months.indexOf(month)));
  const totals = sides.map(side => side.total);
  const lines = new Map(Array.from(basket, ([id, count]) => [id, {
    name:byId.get(id).name, count, amounts:sides.map(side => side.lines.get(id))
  }]));
  const partial = totals.includes(null) && sides.length === 2;
  return {totals, lines, matched:partial ? sharedSubtotal(...sides) : null};
}

// Use the actual columns, which may compare different months or different areas.
// Leave out an entire line, including any extra packages, without editing the basket.
export function largestGap({totals, lines}) {
  if (lines.size < 2 || totals.length !== 2 || !totals.every(Number.isFinite)) return null;
  const differences = [...lines.values()].map(({name, count, amounts}) =>
    ({name, count, gap:amounts[0] - amounts[1]}));
  const size = Math.max(...differences.map(item => Math.abs(item.gap)));
  if (!size) return null;
  const leaders = differences.filter(item => Math.abs(item.gap) === size);
  return {...leaders[0], tied:leaders.length > 1, without:totals[0] - totals[1] - leaders[0].gap};
}

const dollars = new Intl.NumberFormat('en-CA', {style:'currency', currency:'CAD'});
const money = cents => cents === null ? '—' : dollars.format(cents / 100);
const date = new Intl.DateTimeFormat('en-CA', {month:'short', year:'numeric', timeZone:'UTC'});
const monthLabel = column => date.format(new Date(column.month + '-01T00:00Z'));
const describe = (data, column) => data.groups[column.area] + ' · ' + monthLabel(column);
const button = (text, click) => {
  const action = element('button', text);
  action.type = 'button';
  action.addEventListener('click', click);
  return action;
};
const line = (tag, name, text) => {
  const el = element(tag, text);
  el.className = name;
  return el;
};

function renderStarters(root, data, basket, refresh) {
  const lists = starterLists(data.products);
  root.hidden = !lists.length;
  if (root.hidden) return;
  const cards = line('div', 'list-cards');
  for (const {name, items} of lists) {
    const card = element('article');
    const count = items.filter(item => !basket.has(item.id)).length;
    const add = button(count ? 'Add ' + count + (count === 1 ? ' item' : ' items') + ' +' : 'In your basket ✓', () => {
      addMissing(items, basket);
      refresh();
      const title = get('basket-heading');
      title.tabIndex = -1;
      title.focus({preventScroll:true});
      title.scrollIntoView({block:'start'});
    });
    add.disabled = !count;
    add.setAttribute('aria-label', add.textContent + ' · ' + name);
    const contents = element('p', items.map(item => item.name.split(',')[0]).join(' · '));
    card.append(element('h3', name), contents, add);
    cards.append(card);
  }
  const custom = element('a', 'Pick an individual product ↑');
  custom.href = '#search';
  const tip = element('p', 'One published package per item. Existing quantities stay the same. ');
  tip.append(custom);
  root.replaceChildren(element('h2', 'Build a basket'), tip, cards);
}

function printList(data, columns, slip) {
  const sheet = element('article');
  sheet.id = 'market-print-sheet';
  const table = element('table');
  function addRow(part, label, amounts) {
    const row = part.insertRow();
    row.append(element('th', label), ...amounts.map(text => element(part.tagName === 'THEAD' ? 'th' : 'td', text)));
  }
  addRow(table.createTHead(), 'Quantity × package', columns.map(c => describe(data, c)));
  const body = table.createTBody();
  for (const item of slip.lines.values()) {
    addRow(body, item.count + ' × ' + item.name, item.amounts.map(money));
  }
  const foot = table.createTFoot();
  addRow(foot, 'Basket total', slip.totals.map(n => n === null ? 'Incomplete' : money(n)));
  if (slip.matched) {
    const {count, a, b} = slip.matched;
    addRow(foot, 'Matched subtotal · ' + count + ' of ' + slip.lines.size + ' lines', [money(a), money(b)]);
  }
  sheet.append(element('h1', 'Canadian Price Atlas · Shopping list'),
    element('p', 'Line prices include the quantities shown. All prices in Canadian dollars.'), table,
    element('p', 'Monthly averages include sale prices. Actual checkout prices vary. A dash means no published price. Matched subtotals include only items priced on both sides.'),
    element('p', 'Adapted from Statistics Canada, Table 18-10-0245-01. This does not constitute an endorsement by Statistics Canada of this product.'),
    element('strong', 'coolcode.ca/priceatlas/'));
  // Construct the sheet solely from public observations and package counts.
  // Neither the flyer form nor any shelf-price field enters the print DOM.
  get('market-print-sheet')?.remove();
  document.body.append(sheet);
  window.addEventListener('afterprint', () => sheet.remove(), {once:true});
  window.print();
}

let previousSelection = [];
let previousScope;
function renderReceipt(host, data, basket, options) {
  const scope = options.map(o => o.key).join(',');
  if (scope !== previousScope) previousSelection = options.slice(0, 2);
  previousScope = scope;
  const columns = previousSelection;
  const slip = makeSlip(data, basket, columns);
  const head = line('div', 'receipt-head');
  const total = [...basket.values()].reduce((a,b) => a + b, 0);
  const print = button('Print shopping list', () => printList(data, columns, slip));
  print.id = 'market-print';
  head.append(element('h3', total + (total === 1 ? ' package' : ' packages') + ' · CAD'), print);
  const totals = line('div', 'list-totals');
  const matched = slip.matched;
  // Keep the whole area name above the dropdown and the month first in
  // the native control so a narrow screen never hides the chosen date.
  const labels = options.map(o => [o.key, monthLabel(o) + ' · ' + data.groups[o.area]]);
  columns.forEach((column, index) => {
    const panel = element('div');
    const side = index ? 'B' : 'A';
    const title = element('label', 'Price ' + side);
    if (options.length > columns.length) {
      title.textContent += ' · ' + data.groups[column.area];
      const menu = element('select');
      menu.id = 'list-price-' + side;
      setOptions(menu, labels, column.key);
      menu.addEventListener('change', () => {
        const next = options.find(o => o.key === menu.value);
        if (next.key === columns[1-index].key) columns[1-index] = column;
        columns[index] = next;
        renderReceipt(host, data, basket, options);
        get(menu.id).focus({preventScroll:true});
      });
      title.append(menu);
    } else {
      title.append(element('span', describe(data, column)));
    }
    panel.append(title, element('strong', slip.totals[index] === null ? 'Incomplete' : money(slip.totals[index])));
    if (matched) panel.append(element('small', 'Matched ' + money(index ? matched.b : matched.a)));
    totals.append(panel);
  });
  const message = line('p', 'list-message');
  message.setAttribute('role','status');
  const [a,b] = slip.totals;
  if (slip.totals.includes(null)) {
    message.textContent = 'A dash means no published price.' + (matched ?
      ' Matched subtotals include only the ' + matched.count + ' of ' + basket.size + ' lines priced on both sides.' : '');
  } else if (columns.length === 2) {
    const difference = gap => {
      if (!gap) return 'costs the same on both sides';
      const selected = columns[gap > 0 ? 1 : 0];
      const place = data.groups[selected.area];
      const when = monthLabel(selected);
      const label = columns[0].area === columns[1].area ? when :
        columns[0].month === columns[1].month ? place : place + ' (' + when + ')';
      return 'costs ' + money(Math.abs(gap)) + ' less in ' + label;
    };
    message.textContent = 'This basket ' + difference(a-b) + '.';
    const top = largestGap(slip);
    if (top) {
      const detail = line('span', 'list-gap');
      const title = (top.tied ? 'Tied for biggest difference' : 'Biggest difference') +
        ' · ' + (top.count > 1 ? top.count + ' × ' : '') + top.name;
      detail.append(element('strong', title), 'This line ' + difference(top.gap) +
        '. Without it, the basket ' + difference(top.without) + '.');
      message.append(detail);
    }
  }
  const tip = element('small', 'Monthly averages × quantity. ');
  const edit = element('a', 'Change areas or dates');
  edit.href = '#filters';
  tip.append(edit);
  host.replaceChildren(head, totals, message, tip);
  for (const row of get('basket-items').children) {
    const item = slip.lines.get(row.dataset.product);
    const text = item.amounts.map((amount,j) => (j ? 'B ' : 'A ') + money(amount)).join('   ·   ');
    row.querySelector('.line-cost')?.remove();
    row.firstElementChild.append(line('small', 'line-cost', text));
  }
}

// Keep the original number field (and its range checks) for direct edits.
function addSteppers(row) {
  const input = row.querySelector('input');
  input.inputMode = 'numeric';
  const stepper = line('div', 'list-stepper');
  const label = row.querySelector('label');
  const step = delta => {
    const action = button(delta < 0 ? '−' : '+', () => {
      input.stepUp(delta);
      input.dispatchEvent(new Event('change', {bubbles:true}));
      const replacement = [...get('basket-items').children].find(el => el.dataset.product === row.dataset.product);
      const next = replacement.querySelector(delta < 0 ? '.list-stepper button:first-child' : '.list-stepper button:last-child');
      (next.disabled ? replacement.querySelector('input') : next).focus({preventScroll:true});
    });
    action.disabled = input.value === (delta < 0 ? input.min : input.max);
    action.setAttribute('aria-label', (delta < 0 ? 'One less package of ' : 'One more package of ') +
      row.firstElementChild.firstChild.textContent);
    return action;
  };
  label.before(stepper);
  stepper.append(step(-1), label, step(1));
}

export function renderMarketList({data, basket, areas, dates, refresh}) {
  const root = get('market-list');
  renderStarters(root, data, basket, refresh);
  let host = get('market-receipt');
  if (!host) {
    host = element('div');
    host.id = 'market-receipt';
    get('basket-items').before(host);
  }
  if (basket.size) for (const row of get('basket-items').children) addSteppers(row);
  host.hidden = !basket.size || !areas.length || dates[0] > dates[1] || dates.some(date => !data.months.includes(date));
  if (host.hidden) {
    host.replaceChildren();
    previousScope = undefined;
    return;
  }
  renderReceipt(host, data, basket, receiptOptions(areas, dates));
}
