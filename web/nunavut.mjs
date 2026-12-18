const controls = document.querySelector('#survey-controls');
const first = document.querySelector('#survey-a');
const second = document.querySelector('#survey-b');
const result = document.querySelector('#survey-result');
const initial = [first.value, second.value];
const currency = new Intl.NumberFormat('en-CA', {style:'currency', currency:'CAD'});
const price = cents => cents == null ? 'Unavailable' : currency.format(cents / 100);
function difference(a, b) {
  if (a == null || b == null) return 'Unavailable';
  return (a>b ? '+' : a<b ? '−' : '') + price(Math.abs(a-b));
}

function showGaps(products, a, b) {
  const chart = document.querySelector('#gaps');
  const entries = products.flatMap((item, i) => {
    const x = a.prices[i], y = b.prices[i];
    return x == null || y == null || x === y ? [] : [{item, delta:x-y}];
  }).sort((x,y) => Math.abs(y.delta) - Math.abs(x.delta));
  chart.hidden = !entries.length;
  if (!entries.length) return;
  document.querySelector('#gap-note').textContent =
    'Each bar shows how much more one package cost in the named place. Ties at fifth place are included.';
  const cutoff = Math.abs(entries[Math.min(4, entries.length - 1)].delta);
  const list = chart.querySelector('ol');
  list.replaceChildren();
  for (const {item, delta} of entries) {
    if (Math.abs(delta) < cutoff) break;
    const row = document.createElement('li');
    row.textContent = item.name + ' · ' + item.unit;
    const detail = document.createElement('strong');
    detail.textContent = price(Math.abs(delta)) + ' more in ' + (delta > 0 ? first.value : second.value);
    const bar = document.createElement('span');
    bar.className = 'survey-bar';
    bar.setAttribute('aria-hidden','true');
    const fill = document.createElement('i');
    fill.className = delta > 0 ? 'first' : 'second';
    fill.style.width = Math.abs(100 * delta / entries[0].delta) + '%';
    bar.append(fill);
    row.append(detail,bar);
    list.append(row);
  }
}

async function start() {
  const response = await fetch(controls.dataset.source);
  if (!response.ok) throw Error('Survey data unavailable');
  const {places, products} = await response.json();
  const query = new URLSearchParams(location.search);
  for (const [key, select] of [['a',first],['b',second]]) {
    const selected = query.get(key);
    if (Object.hasOwn(places, selected)) select.value = selected;
  }
  function render() {
    const a = places[first.value], b = places[second.value];
    result.textContent = first.value+' '+price(a.basket)+' · '+second.value+' '+price(b.basket)
      +' · difference '+difference(a.basket,b.basket)+'.';
    const warning = document.querySelector('#survey-warning');
    warning.textContent = Array.from(new Set([first.value, second.value]))
      .filter(name => places[name].detailBasket != null)
      .map(name => name+' has two published totals. The summary gives '+price(places[name].basket)
        +' and the Kitikmeot sheet gives '+price(places[name].detailBasket)+'. We use the summary.')
      .join(' ');
    warning.hidden = !warning.textContent;
    showGaps(products,a,b);
    const shared = new URL(location.href);
    shared.search = new URLSearchParams({a:first.value,b:second.value});
    shared.hash = 'compare';
    document.querySelector('#survey-link').href = shared.href;
    document.querySelector('#survey-first').textContent = first.value;
    document.querySelector('#survey-second').textContent = second.value;
    const rows = document.createDocumentFragment();
    products.forEach((item, index) => {
      const row = document.createElement('tr');
      const name = document.createElement('th');
      name.scope = 'row';
      name.textContent = item.name + ' · ' + item.unit;
      row.append(name);
      for (const value of [price(a.prices[index]), price(b.prices[index]), difference(a.prices[index], b.prices[index])]) {
        row.insertCell().textContent = value;
      }
      rows.append(row);
    });
    document.querySelector('#survey-items').replaceChildren(rows);
  }
  function update() {
    const url = new URL(location.href);
    for (const [index,[key,select]] of [['a',first],['b',second]].entries()) {
      if (select.value === initial[index]) url.searchParams.delete(key);
      else url.searchParams.set(key,select.value);
    }
    history.replaceState(null, '', url);
    render();
  }
  controls.addEventListener('change', update);
  document.querySelector('#survey-swap').onclick = () => {
    const old = first.value;
    first.value = second.value;
    second.value = old;
    update();
  };
  render();
  controls.hidden = false;
}
start().catch(() => {
  result.append(' The interactive comparison could not load. The published table and CSV are available below.');
});
