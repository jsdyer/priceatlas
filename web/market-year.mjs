import {element, get, setOptions} from './series.mjs';
import {searchProducts} from './product-search.mjs';

const cad = new Intl.NumberFormat('en-CA', {style:'currency', currency:'CAD'});
const price = amount => cad.format(amount);
const direction = row => row.change < 0 ? 'down' : row.change > 0 ? 'up' : 'same';
// Rank by whole cents so equal dollar movements tie, even at different price levels.
const cents = row => Math.round(100 * row.after) - Math.round(100 * row.before);
const value = (row, measure) => measure === 'dollars' ? cents(row) : row.change;
const sign = amount => amount > 0 ? '+' : amount < 0 ? '−' : '';
const signedPrice = row => sign(cents(row)) + price(Math.abs(cents(row)) / 100);
const signedPercent = row => sign(row.change) + Math.abs(row.change).toFixed(1) + '%';

export function rankChanges(rows, measure, filter = 'all') {
  const ranked = rows.filter(row => filter === 'all' || direction(row) === filter);
  return ranked.sort((a,b) => Math.abs(value(b,measure)) - Math.abs(value(a,measure))
    || a.name.localeCompare(b.name,'en-CA'));
}

function select(id, text, choices) {
  const field = element('label', text);
  const input = element('select');
  input.id = id;
  setOptions(input, choices, choices[0][0]);
  field.append(input);
  return field;
}

// Reuse filters when a visitor changes area or inspects a different month.
function controls() {
  if (get('year-rank')) return;
  const head = get('year-changes').querySelector('.head');
  const tools = element('div');
  tools.className = 'mover-tools';
  tools.append(get('year-area').closest('label'),
    select('year-rank', 'Rank by', [['percent','Percent change'], ['dollars','Dollar change']]));
  head.append(tools);
  const filters = element('div');
  filters.className = 'mover-tools';
  const search = element('label', 'Find a product');
  const field = element('input');
  field.type = 'search';
  field.id = 'year-search';
  field.placeholder = 'Milk, 12 eggs, 454 g butter…';
  field.autocomplete = 'off';
  search.append(field);
  const reset = element('button','Clear filters');
  reset.id = 'year-reset';
  reset.type = 'button';
  filters.append(search, select('year-direction','Price change', [
    ['all','All products'], ['down','Cheaper'], ['up','More expensive'], ['same','Unchanged'],
  ]), reset);
  const count = element('p');
  count.id = 'year-matches';
  count.setAttribute('role','status');
  const top = element('a','Back to the filters ↑');
  top.href = '#year-more';
  top.id = 'year-back';
  get('year-all').before(filters,count);
  get('year-all').after(top);
}

export function renderMovers(rows, onPick, products) {
  controls();
  const picks = get('year-picks'), all = get('year-all'), more = get('year-more');
  const rank = get('year-rank'), search = get('year-search'), filter = get('year-direction');
  rank.disabled = !rows.length;
  let scale;
  function list(items) {
    const box = element('ul');
    for (const item of items) {
      const line = element('li'), button = element('button');
      button.type = 'button';
      button.dataset.product = item.id;
      button.dataset.direction = direction(item);
      button.style.setProperty('--extent', 100 * Math.abs(value(item,rank.value)) / scale + '%');
      const amounts = [signedPercent(item), signedPrice(item)];
      if (rank.value === 'dollars') amounts.reverse();
      button.append(element('b',item.name), element('strong',amounts[0]),
        element('span',price(item.before)+' → '+price(item.after)), element('small',amounts[1]));
      button.addEventListener('click', () => onPick(item));
      line.append(button);
      box.append(line);
    }
    return box;
  }
  // Keep the collapsed view light while the visitor scrubs the monthly chart.
  function showAll() {
    all.replaceChildren();
    if (!more.open || !rows.length) return;
    const query = search.value.trim();
    const matches = query ? new Set(searchProducts(products,query).map(p => p.id)) : null;
    const filtered = matches ? rows.filter(row => matches.has(row.id)) : rows;
    const results = rankChanges(filtered, rank.value, filter.value);
    get('year-reset').hidden = !query && filter.value === 'all';
    get('year-matches').textContent = results.length
      ? results.length + ' of ' + rows.length + ' products · Largest changes first'
      : 'No matches in both months. Try a different product or clear the filters.';
    get('year-back').hidden = results.length < 9;
    if (results.length) all.append(list(results));
  }

  function draw() {
    picks.replaceChildren();
    if (rows.length) {
      scale = Math.max(Number.EPSILON, ...rows.map(row => Math.abs(value(row, rank.value))));
      for (const [label,kind] of [['Largest drops','down'],['Largest rises','up']]) {
        const items = rankChanges(rows, rank.value, kind);
        const column = element('div'), heading = element('h3',label);
        column.dataset.movement = kind;
        if (items.length > 3) {
          const open = element('button', 'All ' + items.length + ' ↓');
          open.type = 'button';
          open.setAttribute('aria-label', 'Show all ' + items.length + (kind === 'down' ? ' price drops' : ' price rises'));
          open.addEventListener('click', () => {
            filter.value = kind;
            search.value = '';
            more.open = true;
            showAll();
            filter.focus({preventScroll:true});
            more.scrollIntoView({block:'start'});
          });
          heading.append(open);
        }
        column.append(heading, items.length ? list(items.slice(0,3)) : element('p','None in these months.'));
        picks.append(column);
      }
    }
    showAll();
  }
  rank.onchange = draw;
  more.ontoggle = showAll;
  search.oninput = filter.onchange = showAll;
  get('year-reset').onclick = () => {
    search.value = '';
    filter.value = 'all';
    showAll();
    search.focus();
  };
  draw();
}
