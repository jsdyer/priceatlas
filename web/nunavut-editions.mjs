// The initial table and every local comparison also work without JavaScript.
const controls = document.querySelector('#edition-controls');
const select = document.querySelector('#edition-item');
const rows = Array.from(document.querySelectorAll('#places tr[data-values]'), row => {
  const link = row.querySelector('a');
  return {row, link, target:link.href, values:JSON.parse(row.dataset.values)};
});
const price = cents => cents == null ? 'Unavailable' : '$'+(cents / 100).toFixed(2);
function render() {
  const item = select.value;
  const url = new URL(location.href);
  if (item === 'basket') url.searchParams.delete('item');
  else url.searchParams.set('item',item);
  let higher = 0, lower = 0, same = 0;
  for (const {row,link,target,values} of rows) {
    const [old, recent] = values[select.selectedIndex];
    if (old != null && recent != null) {
      if (recent > old) higher++;
      else if (recent < old) lower++;
      else same++;
    }
    row.cells[1].textContent = price(old);
    row.cells[2].textContent = price(recent);
    row.cells[3].textContent = old == null || recent == null ? 'Unavailable'
      : (recent > old ? '+' : recent < old ? '−' : '') + price(Math.abs(recent-old));
    link.href = target + (item === 'basket' ? '' : '#item-'+item);
  }
  const matched = higher + lower + same;
  const counts = document.querySelector('#edition-counts');
  counts.textContent = 'March 2025 compared with March 2018 · '+higher+' higher · '+lower+' lower'
    +(same ? ' · '+same+' unchanged' : '')+' · '+matched+' of '+rows.length+' communities with both prices';
  counts.hidden = false;
  url.hash = 'places';
  document.querySelector('#edition-link').href = url.href;
  return url;
}
function restore() {
  const key = new URL(location.href).searchParams.get('item');
  select.value = Array.from(select.options).some(option => option.value === key) ? key : 'basket';
  render();
}
select.addEventListener('change', () => history.replaceState(null, '', render()));
window.addEventListener('pageshow',restore);
restore();
controls.hidden = false;
