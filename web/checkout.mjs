import {receipt, sharedSubtotal, priceGap, groupPackages} from './basket.mjs';

// Match the exact package name. Never turn a different pack into a shelf substitute.
const classic = [
  ['Eggs, 1 dozen', 'Eggs', '1 dozen'],
  ['Milk, 4 litres', 'Milk', '4 L'],
  ['White bread, 675 grams', 'Bread', '675 g'],
  ['Butter, 454 grams', 'Butter', '454 g'],
  ['Bananas, per kilogram', 'Bananas', '1 kg'],
  ['Roasted or ground coffee, 340 grams', 'Coffee', '340 g'],
];
const pantry = [
  ['Cereal, 400 grams','Cereal','400 g'],
  ['Apple juice, 2 litres','Apple juice','2 L'],
  ['Peanut butter, 1 kilogram','Peanut butter','1 kg'],
  ['White rice, 2 kilograms','Rice','2 kg'],
  ['Dry or fresh pasta, 500 grams','Pasta','500 g'],
  classic[5],
];
const currency = new Intl.NumberFormat('en-CA',{style:'currency', currency:'CAD',currencyDisplay:'narrowSymbol'});
const monthFormat = new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'short',timeZone:'UTC'});
const money = cents => cents === null ? 'No price' : currency.format(cents / 100);
const shortArea = code => ({YT:'WH',NT:'YK'})[code] || code;
const el = id => document.getElementById('till-' + id);
function child(parent, tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  parent.append(node);
  return node;
}

export function readTill(raw, codes, months, products) {
  if (!raw) return null;
  try {
    const [a,b,first,second,linked,items] = JSON.parse(raw);
    if (!codes.includes(a) || !codes.includes(b) || !months.includes(first) || !months.includes(second) ||
        typeof linked !== 'boolean' || (linked && first !== second) || !Array.isArray(items)) return null;
    const basket = new Map();
    for (const [id,n] of items) {
      if (!products.has(id) || basket.has(id) || !Number.isInteger(n) || n < 1 || n > 99) return null;
      basket.set(id,n);
    }
    return {a,b,first,second,linked,basket};
  } catch { return null; }
}

// A click (including keyboard activation) flies the item across the glass.
// A pointer drag must reach the scanner. Releasing elsewhere cancels the scan.
function makeDraggable(button, icon, scan) {
  const scanner = el('scanner');
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const offset = (x,y) => 'translate(' + (x-38) + 'px,' + (y-31) + 'px)';
  function floating() {
    const copy = icon.cloneNode(true);
    copy.classList.add('till-flying');
    document.body.append(copy);
    return copy;
  }
  let start, ghost, dragged = false;
  function over(x,y) {
    const r = scanner.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }
  button.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    dragged = false;
    start = {x:event.clientX,y:event.clientY,id:event.pointerId};
    button.setPointerCapture(event.pointerId);
  });
  button.addEventListener('pointermove', event => {
    if (start?.id !== event.pointerId) return;
    const {clientX:x,clientY:y} = event;
    if (!dragged && Math.hypot(x-start.x,y-start.y) < 7) return;
    dragged = true;
    ghost ||= floating();
    ghost.style.transform = offset(x,y);
    scanner.toggleAttribute('data-over',over(x,y));
  });
  function finish(event) {
    if (start?.id !== event.pointerId) return;
    start = null;
    ghost?.remove();
    ghost = null;
    scanner.removeAttribute('data-over');
    if (event.type === 'pointerup' && dragged && over(event.clientX,event.clientY)) scan();
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture']) button.addEventListener(type,finish);
  button.addEventListener('click', event => {
    if (dragged && event.detail) return;
    if (!reduced() && icon.animate) {
      const a = icon.getBoundingClientRect(), b = scanner.querySelector('.till-glass').getBoundingClientRect();
      const copy = floating();
      const motion = copy.animate([
        {transform:offset(a.left+a.width/2,a.top+a.height/2)},
        {transform:offset(b.left+b.width/2,b.top+b.height/2),offset:.8},
        {transform:offset(b.left+b.width/2,b.top+b.height/2)+' scale(.65)',opacity:0},
      ],{duration:320,easing:'ease-in-out'});
      motion.onfinish = motion.oncancel = () => copy.remove();
    }
    scan();
  });
}

export function openCheckout(data, query) {
  const {months,products,coverage,groups} = data;
  const byId = new Map(products.map(p=>[p.id,p]));
  const codes = Object.keys(coverage).filter(code=>coverage[code].status === 'published');
  const area = code => ({YT:'Whitehorse',NT:'Yellowknife'})[code] || groups[code];
  const saved = readTill(query.get('till'),codes,months,byId);
  const items = saved?.basket || new Map();
  const a = el('left'), b = el('right'), first = el('first'), second = el('second'), linked = el('linked');
  const catalogue = el('catalogue'), sound = el('sound'), scanner = el('scanner');
  for (const select of [a,b]) {
    for (const code of codes) select.add(new Option(area(code),code));
  }
  a.value = saved?.a || (codes.includes('BC') ? 'BC' : codes[0]);
  b.value = saved?.b || (codes.includes('NS') ? 'NS' : codes.at(-1));
  for (const select of [first,second]) {
    for (const month of [...months].reverse()) select.add(new Option(monthFormat.format(new Date(month+'-15T12:00Z')),month));
  }
  first.value = saved?.first || months.at(-1);
  second.value = saved?.second || first.value;
  linked.checked = saved?.linked ?? true;
  const monthName = month => monthFormat.format(new Date(month+'-15T12:00Z'));
  const cityDates = codes.filter(code=>coverage[code].scope==='city')
    .map(code=>area(code)+' starts in '+monthName(coverage[code].first)).join('. ');
  el('range').textContent = 'The list covers the whole table. Some packages appear in only a few places or months. '+cityDates+'. These are city prices. Nunavut uses a separate survey.';
  let audio, enabled = false, timer;
  function toggleSound(on) {
    enabled = on;
    sound.textContent = on ? 'Sound on' : 'Sound off';
    sound.setAttribute('aria-pressed',String(on));
  }
  function beep() {
    if (!enabled || !audio) return;
    const tone = audio.createOscillator(), volume = audio.createGain(), now = audio.currentTime;
    tone.frequency.value = 1100;
    volume.gain.setValueAtTime(.001,now);
    volume.gain.exponentialRampToValueAtTime(.065,now+.006);
    volume.gain.exponentialRampToValueAtTime(.001,now+.095);
    tone.connect(volume).connect(audio.destination);
    tone.start(now);
    tone.stop(now+.1);
  }
  sound.hidden = !window.AudioContext;
  sound.onclick = async () => {
    if (enabled) return toggleSound(false);
    try {
      audio ||= new AudioContext();
      await audio.resume();
      toggleSound(true);
      beep();
    } catch {
      toggleSound(false);
      sound.textContent = 'Sound unavailable';
      sound.disabled = true;
    }
  };
  const keys = new Map();
  const hasBoth = id => [a,b].every((select,i)=>
    Number.isFinite(byId.get(id).regions[select.value]?.[months.indexOf([first,second][i].value)]));
  const gaps = id => [a,b].map((select,i)=>priceGap(byId.get(id),select.value,
    months.indexOf([first,second][i].value),months,area(select.value)));
  const missingLabel = id => {
    const names = gaps(id).map((gap,i)=>gap ? area([a,b][i].value) : null).filter(Boolean);
    if (!names.length) return '';
    if (names.length===2) return 'No price in either shop';
    if (a.value===b.value) return 'No price in '+(gaps(id)[0] ? first : second).selectedOptions[0].text;
    return 'No '+names[0]+' price';
  };
  const matchedShelf = () => [...keys.keys()].filter(hasBoth);
  function scan(ids) {
    let added = 0;
    for (const id of ids) {
      const n = items.get(id) || 0;
      if (n < 99) { items.set(id,n+1); added++; }
    }
    if (!added) return;
    scanner.setAttribute('data-lit','');
    clearTimeout(timer);
    timer = setTimeout(()=>scanner.removeAttribute('data-lit'),460);
    beep();
    update(added===1 && ids.length===1 ? byId.get(ids[0]).name+' scanned.' : added+' items scanned.');
  }
  let activeShelf = query.get('shelf')==='classic' ? 'classic' : 'pantry';
  function showShelf(value) {
    activeShelf = value;
    keys.clear();
    el('shelf').replaceChildren();
    for (const id of ['pantry','classic']) el(id).setAttribute('aria-pressed',String(value===id));
    const shelf = value==='pantry' ? pantry : classic;
    shelf.forEach(([name,title,unit],index)=>{
      const product = products.find(p=>p.name===name);
      if (!product) return;
      const key = child(el('shelf'),'button',undefined,'package');
      key.type = 'button';
      key.setAttribute('aria-label','Scan '+name);
      const icon = child(key,'span',undefined,'till-goods');
      icon.dataset.art = index;
      if (value==='pantry' && index<5) icon.dataset.row='pantry';
      icon.setAttribute('aria-hidden','true');
      child(key,'span',title);
      child(key,'small',unit);
      const badge = child(key,'b');
      const warning = child(key,'small','','till-warning');
      warning.id = 'till-warning-'+index;
      key.setAttribute('aria-describedby',warning.id);
      keys.set(product.id,{key,badge,title,unit,warning});
      makeDraggable(key,icon,()=>scan([product.id]));
    });
    el('six').hidden = !keys.size;
    if (!keys.size) el('more').open = true;
  }
  showShelf(activeShelf);
  for (const id of ['pantry','classic']) el(id).onclick = () => {
    showShelf(id);
    update('Shelf changed. Your basket is unchanged.');
  };
  el('six').onclick = () => scan([...keys.keys()]);
  el('matched').onclick = () => scan(matchedShelf());
  el('clear').onclick = () => {
    items.clear();
    update('Basket emptied.');
    (keys.values().next().value?.key || catalogue).focus({preventScroll:true});
  };
  el('add').onclick = () => scan([catalogue.value]);
  catalogue.onchange = () => {
    el('add').disabled = items.get(catalogue.value)===99;
    const product = byId.get(catalogue.value);
    const scope = [...new Set([first.value,second.value])].map(month=>{
      const i=months.indexOf(month);
      const absent=codes.filter(code=>!Number.isFinite(product.regions[code]?.[i]));
      return monthName(month)+' · '+(codes.length-absent.length)+' of '+codes.length+' areas have a price.'+
        (absent.length && absent.length<=4 ? ' Missing in '+absent.map(area).join(', ')+'.' : '');
    });
    el('product-gap').textContent = [...new Set([...gaps(product.id),...scope])].filter(Boolean).join(' ');
  };
  for (const input of [a,b,first,second,linked]) input.onchange = () => update('Prices updated.');

  const previousYear = () => String(Number(first.value.slice(0,4))-1)+first.value.slice(4);
  el('year').onclick = () => {
    if (!months.includes(previousYear())) return;
    linked.checked = false;
    b.value = a.value;
    second.value = previousYear();
    update('Comparing the same place one year earlier.');
  };

  let lastPair;
  function update(message) {
    el('year').disabled = !months.includes(previousYear());
    second.disabled = linked.checked;
    if (linked.checked) second.value = first.value;
    const left = receipt(items,byId,a.value,months.indexOf(first.value));
    const right = receipt(items,byId,b.value,months.indexOf(second.value));
    const count = [...items.values()].reduce((total,n)=>total+n,0);
    const where = [a,b].map((select,i)=>shortArea(select.value)+' '+[first,second][i].selectedOptions[0].text);
    for (const [id,{key,badge,warning}] of keys) {
      const n = items.get(id) || 0;
      badge.textContent = n ? '×'+n : '';
      key.disabled = n===99;
      warning.textContent = missingLabel(id);
      key.title = [...new Set(gaps(id))].join(' ').trim();
    }
    const matched = matchedShelf();
    const across = codes.filter(code=>[first.value,second.value].every(month=>
      [...keys.keys()].every(id=>Number.isFinite(byId.get(id).regions[code]?.[months.indexOf(month)]))));
    el('stock').textContent = matched.length+' of '+keys.size+' priced in both shops. '+
      'Full shelf in '+across.length+' of '+codes.length+' areas for '+(first.value===second.value ? monthName(first.value) : 'both months')+'.';
    const latest = months.findLast((_,i)=>[a,b].every(select=>
      [...keys.keys()].every(id=>Number.isFinite(byId.get(id).regions[select.value]?.[i]))));
    el('latest').hidden = !latest || matched.length===keys.size;
    if (latest) {
      el('latest').textContent = 'Use '+monthName(latest)+' for a fully priced shelf';
      el('latest').onclick = () => {
        first.value = latest;
        linked.checked = true;
        update('Both shops now use '+monthName(latest)+'. Your basket is unchanged.');
      };
    }
    el('matched').hidden = !matched.length || matched.length===keys.size;
    el('matched').disabled = matched.every(id=>items.get(id)===99);
    el('matched').textContent = 'Scan '+matched.length+' priced in both';
    el('six').disabled = [...keys.keys()].every(id=>items.get(id)===99);
    el('clear').disabled = !count;
    const pair = [a.value,first.value,b.value,second.value].join('|');
    if (pair!==lastPair) {
      for (const [select,month] of [[a,first.value],[b,second.value]]) {
        const i=months.indexOf(month);
        for (const option of select.options) {
          const code=option.value;
          const n=products.filter(p=>Number.isFinite(p.regions[code]?.[i])).length;
          option.textContent=area(code)+' · '+n+'/'+products.length+
            (coverage[code].scope==='city' ? ' · city only from '+monthName(coverage[code].first) : '');
        }
      }
      const available = groupPackages(catalogue,products,p=>missingLabel(p.id));
      el('coverage').textContent = available+' of '+products.length+' products have prices in both selections.';
      lastPair = pair;
    }
    catalogue.onchange();
    el('a').textContent = shortArea(a.value);
    el('b').textContent = shortArea(b.value);
    el('count').textContent = count+' ITEM'+(count===1?'':'S')+'   /   CAD';
    const incomplete = left.total===null || right.total===null;
    const full = value => value===null ? 'Incomplete' : money(value);
    const shared = sharedSubtotal(left,right);
    const matchedText = !shared ? 'No scanned products have both prices.' :
      'Subtotal for '+shared.count+' of '+items.size+' products priced in both · '+where[0]+' '+money(shared.a)+' / '+where[1]+' '+money(shared.b)+'. '+
      (shared.a===shared.b ? 'These subtotals match.' : money(Math.abs(shared.a-shared.b))+' more in '+where[shared.b>shared.a?1:0]+'.');
    el('display').textContent = count ? shortArea(a.value)+' '+full(left.total)+'  ·  '+shortArea(b.value)+' '+full(right.total) : 'Ready to scan';
    el('feedback').textContent = message || '';
    el('matched-summary').hidden = !incomplete;
    el('matched-summary').textContent = incomplete ? matchedText : '';
    const lines = el('lines');
    lines.replaceChildren();
    if (!count) child(lines,'li','Your items will print here.');
    for (const [id,n] of items) {
      const row = child(lines,'li',undefined,'till-slip');
      const label = child(row,'div',undefined,'till-entry');
      const remove = child(label,'button','−');
      remove.type = 'button';
      remove.setAttribute('aria-label','Remove one '+byId.get(id).name);
      remove.onclick = () => {
        const next = [...lines.children].indexOf(row);
        if (n===1) items.delete(id); else items.set(id,n-1);
        update('Removed one '+byId.get(id).name+'.');
        (lines.children[Math.min(next,items.size-1)]?.querySelector('button') || keys.get(id)?.key || catalogue).focus({preventScroll:true});
      };
      const key = keys.get(id);
      const name = child(label,'span',n+' × '+(key?.title || byId.get(id).name));
      if (key) child(name,'small',key.unit);
      for (const side of [left,right]) {
        const value = side.lines.get(id);
        child(row,'span',money(value),value===null?'till-no-price':'');
      }
      const reasons = [...new Set(gaps(id).filter(Boolean))];
      if (reasons.length) child(row,'small',reasons.join(' '),'till-reason');
    }
    el('total-a').textContent = full(left.total);
    el('total-b').textContent = full(right.total);
    let delta = 'Scan one item or try the whole shelf.';
    if (count) {
      if (incomplete) delta = 'The scan worked. A full total needs every price. Remove the unpriced items or change the place or month.';
      else {
        const gap = right.total-left.total;
        delta = gap ? where[gap>0?1:0]+' costs '+money(Math.abs(gap))+' more.' : 'Both totals match.';
      }
    }
    el('delta').textContent = delta;
    el('status').textContent = [message,el('display').textContent,el('matched-summary').textContent,delta].filter(Boolean).join(' ');
    const state = JSON.stringify([a.value,b.value,first.value,second.value,linked.checked,[...items]]);
    const share = new URL('./',location.href);
    share.searchParams.set('till',state);
    if (activeShelf==='classic') share.searchParams.set('shelf','classic');
    share.hash = 'play';
    el('share').href = share.href;
    const wideReceipt = el('receipt');
    wideReceipt.hidden = first.value!==second.value || a.value===b.value;
    wideReceipt.href = './receipt-time-machine/?'+new URLSearchParams({
      left:a.value,right:b.value,month:first.value,
      basket:[...items].map(([id,n])=>id+':'+n).join(','),
    });
    if (message && query.get('embed')!=='1') {
      const current = new URL(location.href);
      current.searchParams.set('till',state);
      if (activeShelf==='classic') current.searchParams.set('shelf','classic');
      else current.searchParams.delete('shelf');
      current.hash = 'play';
      history.replaceState(null,'',current);
    }
  }
  update();
  el('body').hidden = false;
  el('loading').hidden = true;
  if (query.has('till') && !saved) {
    el('loading').textContent = 'This checkout link contains an unavailable selection. The basket has been reset.';
    el('loading').hidden = false;
  }
  // The chart above grows as its snapshot arrives. Keep a direct checkout link in view.
  if (location.hash==='#play' && query.get('embed')!=='1') requestAnimationFrame(()=>document.getElementById('play').scrollIntoView());
}
