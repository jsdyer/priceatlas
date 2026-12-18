import {receipt} from './basket.mjs';
import {element, subtractMonths} from './series.mjs';

// All differences are integer CAD cents, first area minus second. A line is
// the full selected quantity of a published package, even when tied for first.
export function basketTimeline(data, items, areas, start, end) {
  const byId = new Map(data.products.map(p => [p.id, p]));
  const first = data.months.indexOf(start), last = data.months.indexOf(end);
  if (!items.size || first < 0 || last < first || areas.length !== 2 || areas[0] === areas[1]) return [];
  const timeline = [];
  for (let i = first; i <= last; i++) {
    const month = data.months[i];
    const [a, b] = areas.map(code => receipt(items, byId, code, i));
    const lines = Array.from(items, ([id, quantity]) => {
      const left = a.lines.get(id), right = b.lines.get(id);
      return {id, quantity, product:byId.get(id), left, right,
        gap:left === null || right === null ? null : left - right};
    });
    const missing = lines.filter(line => line.gap === null);
    const gap = missing.length ? null : a.total - b.total;
    const size = missing.length ? 0 : Math.max(...lines.map(line => Math.abs(line.gap)));
    const leaders = size ? lines.filter(line => Math.abs(line.gap) === size) : [];
    // Removing one whole line must strictly reverse the sign. A tie on either
    // side, or a flip involving only the available subtotal, does not qualify.
    const flips = gap ? lines.filter(line => gap * (gap - line.gap) < 0) : [];
    const previous = timeline.at(-1);
    let event = '';
    if (previous && !missing.length) {
      if (previous.missing.length || previous.month !== subtractMonths(month, 1)) event = 'After a gap';
      else if (!leaders.length && previous.leaders.length) event = 'All lines equal';
      else if (leaders.length && !previous.leaders.length) event = 'First difference';
      else if (leaders.some((line, n) => line.id !== previous.leaders[n]?.id) ||
               leaders.length !== previous.leaders.length) event = 'New leader';
    }
    timeline.push({month, left:a.total, right:b.total, gap, missing, leaders, flips, event});
  }
  return timeline;
}

const label = new Intl.DateTimeFormat('en-CA', {month:'short', year:'numeric', timeZone:'UTC'});
const date = month => label.format(new Date(month+'-01T00:00Z'));
const dollars = cents => '$'+(cents/100).toFixed(2);
const code = c => ({YT:'WH',NT:'YK'})[c] || c;
const link = (text, href) => Object.assign(element('a', text), {href});
const names = lines => lines.map(line => line.product.name).join(' / ');

export function showTimeline(root, {data, items, areas, start, end, month, onMonth, basis}) {
  const rows = basketTimeline(data, items, areas, start, end);
  root.hidden = !rows.length;
  if (!rows.length) {root.replaceChildren(); return;}
  const [left, right] = areas;
  const higher = gap => gap ? dollars(Math.abs(gap))+' more in '+code(gap > 0 ? left : right) : 'same cost';
  const prefix = onMonth ? '../' : './';
  const [a,b] = areas.map(c => data.groups[c]);
  const header = element('div');
  header.className = 'flip-header';
  header.append(element('h2','Which item flipped the total?'),
    element('span',a+' / '+b+' · '+date(start)+(end === start ? '' : ' – '+date(end))));
  const body = element('div');
  body.className = 'flip-body';
  const selected = element('div');
  selected.className = 'flip-result';
  selected.setAttribute('aria-live','polite');
  const history = element('div');
  const switches = rows.filter(r => r.event === 'New leader');
  const changes = switches.length;
  const missing = rows.filter(r => r.missing.length).length;
  history.append(element('h3','Largest line gap by month'),
    element('p',changes+' leader '+(changes === 1 ? 'change' : 'changes')+' · '+
      (rows.length - missing)+' of '+rows.length+' complete. Select a month to see its totals.'));
  if (changes) {
    const latest = switches.at(-1);
    const previous = rows[rows.indexOf(latest)-1];
    history.append(element('p','Last change · '+date(latest.month)+' · '+names(previous.leaders)+' → '+names(latest.leaders)));
  }
  const list = element('ol');
  list.className = 'flip-months';
  history.append(list);
  const byMonth = new Map();

  function receiptLink(row, excluded) {
    const basket = [...items].filter(([id]) => id !== excluded).map(([id,q]) => id+':'+q).join(',');
    const params = new URLSearchParams({left,right,a:start,through:end,month:row.month,basket});
    if (basis === 'average') params.set('basis',basis);
    return prefix+'receipt-time-machine/?'+params+(excluded ? '#receipt' : '#basket-timeline');
  }

  function inspect(row) {
    for (const [key, button] of byMonth) button.setAttribute('aria-pressed',String(row.month === key));
    const current = byMonth.get(row.month);
    if (current.offsetTop < list.scrollTop || current.offsetTop + current.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTop = current.offsetTop - (list.clientHeight - current.offsetHeight)/2;
    const time = element('h3', date(row.month)+' · Full basket');
    const totals = element('p');
    totals.className = 'flip-totals';
    for (const [area, amount] of [[left,row.left],[right,row.right]]) {
      totals.append(element('span',code(area)+' '+(amount === null ? 'incomplete' : dollars(amount))));
    }
    selected.replaceChildren(time,totals);
    if (row.missing.length) {
      selected.append(element('strong','No complete comparison'),
        element('p','No leader or reversal can be established. Missing prices for '+
          row.missing.map(line => line.product.name+' ('+[line.left === null ? code(left) : '',line.right === null ? code(right) : ''].filter(Boolean).join(', ')+')').join(' · ')+'.'));
    } else {
      selected.append(element('strong',row.gap ? higher(row.gap) : 'The totals match.'));
      if (row.leaders.length) {
        const note = element('p',row.leaders.length > 1 ? 'Tied for the largest gap' : 'Largest gap');
        note.className = 'flip-caption';
        selected.append(note);
        for (const line of row.leaders) {
          const params = new URLSearchParams({product:line.id,areas:areas.join(','),from:start,through:end,month:row.month});
          const item = element('p');
          const chart = link(line.quantity+' × '+line.product.name,prefix+'?'+params+'#plot');
          item.append(chart,element('span',code(left)+' '+dollars(line.left)+' / '+code(right)+' '+dollars(line.right)+' · '+higher(line.gap)));
          selected.append(item);
        }
      } else selected.append(element('p','Every line costs the same in both areas.'));
      for (const line of row.flips) {
        const result = element('p');
        result.className = 'flip-reversal';
        result.append(element('strong','Without '+line.quantity+' × '+line.product.name),
          element('span',code(left)+' '+dollars(row.left-line.left)+' / '+code(right)+' '+dollars(row.right-line.right)+' · '+higher(row.gap-line.gap)),
          link('Open this shorter receipt',receiptLink(row,line.id)));
        selected.append(result);
      }
      if (!row.flips.length && row.gap) selected.append(element('p',items.size === 1 ?
        'There is only one item in this basket.' : 'Removing any one line leaves the same area cheaper or brings the totals level.'));
      if (row.leaders.length) {
        const sources = element('details');
        sources.append(element('summary','Check these prices in the source'));
        for (const line of row.leaders) {
          sources.append(element('p',line.product.name+' · '+row.month+' · '+
            areas.map(c => code(c)+' '+line.product.vectors[c]).join(' / ')));
        }
        sources.append(link('Open Statistics Canada table 18-10-0245-01',data.source));
        selected.append(sources);
      }
    }
    selected.append(link(onMonth ? 'Link to this month' : 'Open this month in Receipt time machine', receiptLink(row)));
  }

  const largest = Math.max(...rows.map(r => Math.abs(r.leaders[0]?.gap ?? 0)));
  for (const row of rows) {
    const entry = element('li');
    const button = element('button');
    button.type = 'button';
    button.dataset.month = row.month;
    const marker = element('span',date(row.month));
    const description = element('span');
    const text = row.missing.length ? 'Missing prices' : !row.leaders.length ? 'All lines equal' :
      (row.leaders.length > 1 ? 'Tie · ' : '') + names(row.leaders);
    description.append(element('strong',text));
    if (row.leaders.length) {
      const scale = element('meter');
      scale.max = largest;
      scale.value = Math.abs(row.leaders[0].gap);
      scale.setAttribute('aria-hidden','true');
      description.append(element('small',row.leaders.map(line => higher(line.gap)).join(' / ')),scale);
    }
    if (row.event && row.event !== text) marker.append(element('small',row.event));
    button.append(marker,description);
    button.addEventListener('click', () => {inspect(row); onMonth?.(row.month);});
    entry.append(button);
    list.append(entry);
    byMonth.set(row.month,button);
  }
  body.append(selected,history);
  const note = element('p','Bars show the largest line gap in each month, scaled to the biggest in this period. We compare the absolute difference after multiplying each price by your quantity. A change in the leading item or tied group counts once. Missing months break the sequence. A reversal means removing one whole line makes the other area cheaper. ');
  note.className = 'flip-note';
  note.append(link('Statistics Canada table 18-10-0245-01','https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1810024501'));
  root.replaceChildren(header,body,note);
  inspect(rows.find(row => row.month === month) ?? rows.at(-1));
}
