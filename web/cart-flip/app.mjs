import {roundsFor, choices, playState, linkFor, compare, historyLink} from './model.mjs';

const el = id => document.getElementById(id);
const data = JSON.parse(el('data').textContent);
const rounds = roundsFor(data);
const cash = cents => '$' + (cents/100).toFixed(2);
const gap = diff => Math.abs(diff) < 100 ? Math.abs(diff)+'¢' : cash(Math.abs(diff));
const date = month => new Date(month+'-01T00:00:00Z').toLocaleDateString('en-CA',
  {timeZone:'UTC', month:'short',year:'numeric'});
const province = code => ({BC:'B.C.', PE:'P.E.I.', NL:'N.L.'})[code] || data.groups[code];
const label = r => date(r.month) + ' · ' + r.low.code + ' vs ' + r.high.code;
let round, removed, available;
const rowButtons = [];
const productById = new Map(data.products.map(p=>[p.id,p]));

function syncLink() {
  const value = linkFor(round, removed);
  if (location.hash !== value) history.replaceState(null,'',value);
  el('copied').textContent = '';
  el('copy-url').hidden = true;
  el('warning').hidden = true;
}

function row(product) {
  const tr = document.createElement('tr');
  const head = document.createElement('th');
  head.scope = 'row';
  const button = document.createElement('button');
  button.type = 'button';
  button.append(product.name);
  const unit = document.createElement('small');
  unit.textContent = product.size;
  button.append(unit);
  button.addEventListener('click', () => choose(product));
  head.append(button);
  tr.append(head);
  tr.insertCell();
  tr.insertCell();
  rowButtons.push({product, tr, button});
  return tr;
}

function pickButton(product) {
  const template = el('pick').content.firstElementChild.cloneNode(true);
  template.dataset.id = product.id;
  template.querySelector('use').setAttribute('href','#'+product.icon);
  template.querySelector('span').textContent = product.name;
  template.querySelector('small').textContent = product.size;
  template.addEventListener('click',()=>choose(product));
  return template;
}

function describe(side, region, price, cheaper) {
  const card = el(side);
  card.querySelector('b').textContent = data.groups[region.code];
  card.querySelector('strong').textContent = cash(price);
  card.classList.toggle('cheaper', cheaper);
  for (const icon of card.querySelectorAll('.goods')) {
    icon.classList.toggle('gone',!!removed && icon.classList.contains(removed.icon));
  }
}

function render() {
  const {low,high} = round;
  const {left,right,difference} = compare(round,removed);
  const target = province(high.code);
  const correct = difference < 0;
  const before = high.total - low.total;
  const verdict = difference === 0 ? 'Both carts cost the same'
    : target + ' costs ' + gap(difference) + (correct ? ' less' : ' more');
  el('question').textContent = !removed ? 'What makes ' + target + ' cheaper?'
    : correct ? removed.name + (['apples','bananas','eggs'].includes(removed.icon) ? ' flip' : ' flips') + ' the total!' : difference ? province(low.code) + ' still costs less' : 'It’s a tie!';
  el('instruction').textContent = removed
    ? 'Without ' + removed.name.toLowerCase() + ' · ' + removed.size
    : 'Take one item out of both carts.';
  el('gap').textContent = verdict;
  el('counter').classList.toggle('flipped', correct);
  describe('left',low,left,left < right);
  describe('right',high,right,right < left);
  el('cart-result').textContent = removed
    ? cash(low.lines.get(removed.id))+' off in '+low.code+' · '+cash(high.lines.get(removed.id))+' off in '+high.code+
      '. '+(correct ? target+' went from '+gap(before)+' more to '+gap(difference)+' less.' : 'Try another item.') : '';
  for (const button of el('cart-picks').children) {
    button.setAttribute('aria-pressed',String(removed===productById.get(button.dataset.id)));
  }
  el('reset').hidden = !removed;
  for (const {product,tr,button} of rowButtons) {
    tr.classList.toggle('out',removed===product);
    button.setAttribute('aria-pressed',String(removed===product));
    tr.cells[1].textContent = cash(low.lines.get(product.id));
    tr.cells[2].textContent = cash(high.lines.get(product.id));
  }
  const [total,subtotal] = document.querySelectorAll('tfoot tr');
  total.cells[1].textContent = cash(low.total);
  total.cells[2].textContent = cash(high.total);
  subtotal.hidden = !removed;
  if (removed) {
    el('subtotal').textContent = 'No '+removed.name.toLowerCase();
    subtotal.cells[1].textContent = cash(left);
    subtotal.cells[2].textContent = cash(right);
  }
  el('receipt-gap').textContent = verdict;
}

function choose(product) {
  removed = removed===product ? null : product;
  render();
  syncLink();
}

function showRound(next, drop=null) {
  round = next;
  removed = drop;
  el('cart-picks').replaceChildren(...choices(round,data.products).map(pickButton));
  el('month').textContent = date(round.month);
  el('month').dateTime = round.month;
  el('low').textContent = round.low.code;
  el('high').textContent = round.high.code;
  el('match').value = round.name;
  el('cart-open').href = historyLink(data,round);
  render();
}

function filter(area) {
  available = rounds.filter(r=> !area || r.low.code===area || r.high.code===area);
  el('match').replaceChildren(...available.map(r=>new Option(label(r),r.name)));
  el('next').hidden = available.length < 2;
  el('status').textContent = available.length.toLocaleString('en-CA') + (available.length===1 ? ' round' : ' rounds') + ' · Monthly averages in CAD';
}

function restore() {
  const state = playState(location.hash,rounds,data.products);
  el('area').value = '';
  filter('');
  showRound(state.round,state.removed);
  el('warning').hidden = !state.missing;
  el('warning').textContent = state.missing ? 'That round isn’t available. Try this one instead.' : '';
  el('copied').textContent='';
  el('copy-url').hidden=true;
}
function start(next) {
  showRound(next);
  syncLink();
  el('question').focus({preventScroll:true});
  window.scrollTo(0,0);
}

if (!rounds.length) {
  el('status').textContent = 'No complete comparisons in this edition. Browse Price Atlas for other products.';
  el('peek').hidden=true;
} else {
  for (const cart of document.querySelectorAll('.carts svg')) {
    cart.replaceChildren(...Array.from(el('trolley').children, node=>node.cloneNode(true)));
  }
  const areas = Object.entries(data.groups).filter(([code])=>rounds.some(r=>r.low.code===code || r.high.code===code));
  el('area').replaceChildren(new Option('Any province',''), ...areas.map(([code, name])=>new Option(name,code)));
  document.querySelector('tbody').replaceChildren(...data.products.map(row));
  el('area').onchange=()=>{
    filter(el('area').value);
    start(available[0]);
  };
  el('match').onchange=()=>start(available[el('match').selectedIndex]);
  el('next').onclick=()=>{
    const index = available.indexOf(round);
    start(available[(index+1) % available.length]);
  };
  el('reset').onclick=()=>{choose(removed); el('cart-picks').firstElementChild.focus({preventScroll:true});};
  el('share').onclick=async()=>{
    const url = new URL(linkFor(round,removed),location.href);
    try {
      await navigator.clipboard.writeText(url.href);
      el('copied').textContent='Link copied';
    } catch {
      el('copy-url').hidden=false;
      el('copy-url').value=url.href;
      el('copy-url').select();
    }
  };
  restore();
  el('peek').onclick=e=>{
    if (e.ctrlKey || e.shiftKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    el('receipt').focus({preventScroll:true});
    el('receipt').scrollIntoView();
  };
  window.addEventListener('hashchange',restore);
  el('counter').hidden = el('receipt').hidden = document.querySelector('.custom').hidden = false;
}
