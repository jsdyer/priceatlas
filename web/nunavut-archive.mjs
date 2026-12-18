// Only the historical surveys belong on this chart. Each pair is from the same March.
const byId = id => document.getElementById(id);
const data = JSON.parse(byId('history-data').textContent);
const years = Object.keys(data.years);
const a = byId('history-a'), b = byId('history-b'), item = byId('history-item');
const table = [...document.querySelectorAll('#matrix tbody tr')];
const chart = byId('history-chart'), proof = byId('history-source');
const currency = v => v == null ? '—' : '$'+(v/100).toFixed(2);
const selection = () => item.selectedOptions[0].textContent;
const nameOf = row => row.querySelector('th a').textContent;
function node(tag, text) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  return el;
}

function lookup(year,name) {
  const record = data.years[year].places[name];
  if (!record) return {year,name,value:null,note:'No column in the 2013 comparison.'};
  const pos = item.selectedIndex;
  const value = pos ? record.prices[pos-1] : record.basket;
  const label = pos ? record.label : record.summaryLabel;
  const cell = pos ? record.column+(pos+4) : record.summaryCell;
  const sheet = pos ? record.sheet : 'Food Basket Comparisons';
  let note = '';
  if (value == null) note = 'Source zero treated as unavailable.';
  else if (!pos && record.detailBasket != null) note = 'Detail sheet total '+currency(record.detailBasket)+'. Summary shown.';
  else if (year==='2018' && ['Arviat','Baker Lake','Iqaluit','Sanirajak'].includes(name) && !pos)
    note = 'See the source notes on item amounts.';
  return {year,name,value,label,cell,sheet,note};
}

function source(year) {
  return data.sources[data.years[year].source].workbook;
}

function inspect(points) {
  const year = points[0].year;
  const link = node('a','March '+year+' · Open workbook');
  link.href = source(year);
  proof.replaceChildren(link);
  for (const {name,value,note,sheet,cell,label} of points) {
    const ref = cell ? ' · '+sheet+' '+cell+' · '+label : '';
    proof.append(node('span',name+' '+currency(value)+ref+(note?' · '+note:'')));
  }
}

function urlFor(place) {
  const url = new URL(location.href);
  url.search = new URLSearchParams({a:place,b:b.value,item:item.value});
  url.hash = 'history';
  return url;
}

function render(update) {
  const pairs = years.map(y => [lookup(y,a.value),lookup(y,b.value)]);
  const maximum = Math.max(1,...pairs.flat().map(p => p.value ?? 0));
  const comparable = pairs.filter(pair => pair.every(p => p.value!=null));
  const dearer = comparable.filter(([first,second]) => first.value>second.value).length;
  const lower = comparable.filter(([first,second]) => first.value<second.value).length;
  const equal = comparable.length-dearer-lower;
  byId('history-heading').textContent = selection();
  byId('history-result').textContent = a.value===b.value ?
    'Both columns show '+a.value+'. Choose another area to compare.' :
    a.value+' vs '+b.value+' · '+comparable.length+' of '+years.length+' March surveys have both prices. '+
    a.value+' cost more in '+dearer+' and less in '+lower+'.'+(equal ? ' Ties · '+equal+'.' : '');
  const note = byId('history-warning');
  note.hidden = item.value !== 'frozen-pizza';
  note.textContent = 'The earlier tables say “per unit”. Only 2017 and 2018 specify a pizza over 799 g. Compare places within a year.';
  chart.replaceChildren();
  const heading = node('div');
  heading.className = 'archive-legend';
  heading.append(node('span','March'),node('span',a.value),node('span',b.value));
  chart.append(heading);
  for (const pair of pairs) {
    const year = pair[0].year;
    const group = node('div');
    const link = node('a',year);
    link.href = source(year);
    link.setAttribute('aria-label','March '+year+' workbook');
    group.append(link);
    for (const entry of pair) {
      const button = node('button',entry.value==null ? 'No price' : currency(entry.value)+(entry.note?' †':''));
      button.type = 'button';
      button.setAttribute('aria-label',entry.name+', March '+year+', '+button.textContent+'. Show source cells.');
      const bar = node('i');
      bar.style.width=(100*(entry.value ?? 0)/maximum)+'%';
      button.append(bar);
      button.addEventListener('click',()=>inspect(pair));
      group.append(button);
    }
    chart.append(group);
  }
  inspect(pairs.at(-1));
  byId('measure-name').textContent = selection()+' · CAD';
  for (const row of table) {
    const name=nameOf(row);
    row.querySelector('th a').href = urlFor(name);
    row.classList.toggle('current-area',name===a.value || name===b.value);
    years.forEach((year,i)=>{
      const {value,note}=lookup(year,name);
      row.cells[i+1].textContent=currency(value)+(note && (year!=='2013')?' †':'');
    });
  }
  const url=urlFor(a.value);
  byId('history-share').href=url.href;
  if (update) history.replaceState(null,'',url);
}

function restore() {
  const query=new URLSearchParams(location.search);
  for (const [control,key,fallback] of [[a,'a','Iqaluit'],[b,'b','Nunavut'],[item,'item','basket']]) {
    const val=query.get(key);
    control.value=[...control.options].some(o=>o.value===val) ? val : fallback;
  }
  render(false);
}
for (const control of [a,b,item]) control.addEventListener('change',()=>render(true));
window.addEventListener('pageshow',restore);
restore();
byId('history').hidden=false;
