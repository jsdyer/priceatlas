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
  controls.addEventListener('change', () => {
    const url = new URL(location.href);
    for (const [index,[key,select]] of [['a',first],['b',second]].entries()) {
      if (select.value === initial[index]) url.searchParams.delete(key);
      else url.searchParams.set(key,select.value);
    }
    history.replaceState(null, '', url);
    render();
  });
  render();
  controls.hidden = false;
}
start().catch(() => {
  result.append(' The interactive comparison could not load. The published table and CSV are available below.');
});
