import {get, element} from './series.mjs';

// Keep the site's date and privacy notice next to the comparison, away from the inputs.
export function moveNotice() {
  document.addEventListener('DOMContentLoaded', () => {
    const notice = document.querySelector('main cc-notice');
    if (notice) get('explore').after(notice);
  }, {once:true});
}

function closeMatches() {
  get('suggestions').hidden = true;
  get('search').setAttribute('aria-expanded', 'false');
  get('search').removeAttribute('aria-activedescendant');
}

function selectMatch(option) {
  for (const row of get('matches').children) row.setAttribute('aria-selected', String(option === row));
  get('search').setAttribute('aria-activedescendant', option.id);
}

function showMatches(preview) {
  closeMatches();
  const search = get('search');
  const options = get('product').options;
  get('show-product').disabled = !options.length;
  if (!search.value.trim() || !options.length || document.activeElement !== search) return;
  const rows = Array.from(options).slice(0, 6).map((o,i) => {
    const row = element('li');
    row.append(element('span', o.textContent));
    if (preview) {
      const price = preview.price(o.value);
      row.append(element('strong', price ?? 'No price'));
    }
    row.id = 'match-' + i;
    row.dataset.id = o.value;
    row.setAttribute('role','option');
    return row;
  });
  get('matches').replaceChildren(...rows);
  const count = options.length === 1 ? '1 match' : options.length + ' matches';
  const total = options.length > 6 ? 'See all ' + options.length + ' in Product and size' : count;
  get('found').textContent = preview ? preview.label + ' · ' + total : total;
  get('suggestions').hidden = false;
  search.setAttribute('aria-expanded', 'true');
  selectMatch(rows.find(row => row.dataset.id === get('product').value) || rows[0]);
}

function setupFinder(data, setupProducts, render, matchPrices) {
  const search = get('search');
  function choose(id, focusChart) {
    if (!id) return;
    search.value = '';
    closeMatches();
    setupProducts(id);
    render();
    if (focusChart && !get('plot').hidden) {
      get('chart-title').focus({preventScroll:true});
      get('plot').scrollIntoView({block:'nearest'});
    }
  }
  const lookup = search.closest('.product-lookup');
  const pick = () => {
    const active = search.getAttribute('aria-activedescendant');
    choose(active ? get(active).dataset.id : get('product').value, true);
  };
  get('matches').addEventListener('mousedown', e => e.preventDefault());
  get('matches').addEventListener('click', e => choose(e.target.closest('[data-id]')?.dataset.id, true));
  get('show-product').addEventListener('click', pick);
  search.addEventListener('input', () => {
    const previous = get('product').value;
    // Rank the new query from scratch, keeping the current item when the text is cleared.
    setupProducts(search.value.trim() ? undefined : previous);
    render({sameProduct: previous === get('product').value});
    showMatches(matchPrices());
  });
  search.addEventListener('focus', () => showMatches(matchPrices()));
  document.addEventListener('pointerdown', e => {
    if (!lookup.contains(e.target)) closeMatches();
  });
  document.addEventListener('focusin', e => {
    if (!lookup.contains(e.target)) closeMatches();
  });
  search.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'Escape' && !get('suggestions').hidden) {
      e.preventDefault();
      closeMatches();
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      pick();
    }
    if (['ArrowDown','ArrowUp'].includes(e.key)) {
      if (get('suggestions').hidden) showMatches(matchPrices());
      if (get('suggestions').hidden) return;
      e.preventDefault();
      const rows = Array.from(get('matches').children);
      const index = rows.findIndex(row => row.getAttribute('aria-selected') === 'true');
      const next = rows[(index + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length];
      selectMatch(next);
      next.scrollIntoView({block:'nearest'});
    }
  });
  get('add-another').addEventListener('click', e => {
    e.preventDefault();
    search.focus({preventScroll:true});
    search.select();
    search.scrollIntoView({block:'center'});
  });
  for (const [short, name] of [
    ['Eggs','Eggs, 1 dozen'], ['Milk','Milk, 4 litres'], ['Bread','White bread, 675 grams'],
    ['Butter','Butter, 454 grams'], ['Coffee','Roasted or ground coffee, 340 grams']
  ]) {
    const product = data.products.find(row => row.name === name);
    if (!product) continue;
    const button = element('button', short);
    button.type = 'button';
    button.dataset.quickProduct = product.id;
    button.title = name;
    button.addEventListener('click', () => choose(product.id, false));
    document.querySelector('.popular').append(button);
  }
}

function setupPlaces(data, boxes, render) {
  const dialog = get('area-chooser');
  const choices = get('area-options');
  const source = boxes.filter(box => !box.disabled);
  const inputs = source.map(box => {
    const label = element('label');
    const field = element('input');
    field.type = 'checkbox';
    field.value = box.value;
    label.append(field, element('span', data.groups[box.value]));
    choices.append(label);
    return field;
  });
  const update = () => {
    const n = inputs.filter(field => field.checked).length;
    get('apply-areas').disabled = !n;
    get('apply-areas').textContent = n ? 'Compare (' + n + ')' : 'Compare';
  };
  get('pick-areas').onclick = () => {
    inputs.forEach((field,i) => field.checked = source[i].checked);
    update();
    dialog.showModal();
  };
  choices.onchange = update;
  get('close-areas').onclick = () => dialog.close();
  get('reset-areas').onclick = () => { inputs.forEach(field => field.checked = false); update(); };
  get('pick-all').onclick = () => { inputs.forEach(field => field.checked = true); update(); };
  get('apply-areas').onclick = () => {
    source.forEach((box,i) => box.checked = inputs[i].checked);
    dialog.close();
    render();
  };
}

export function refreshTools(areas, product, badRange) {
  closeMatches();
  get('show-product').disabled = !product;
  get('shelf-shortcut').hidden = !product || badRange;
  get('annual-shortcut').hidden = badRange;
  get('shrink').href = './shrinkflation/';
  get('flyer-shortcut').href = get('flyer-compare').href = './flyer-deals/';
  get('share-feedback').replaceChildren();
  const menu = get('comparison');
  get('place-brief').textContent = areas.length > 3 ? areas.length + ' areas'
    : areas.join(' + ') || 'Choose areas';
  menu.querySelector('[value="custom"]').textContent = menu.value === 'custom'
    ? areas.length > 3 ? areas.length+' selected areas' : areas.join(' + ') || 'Choose areas…'
    : 'Choose other areas…';
  for (const button of document.querySelectorAll('[data-quick-product]')) {
    button.setAttribute('aria-pressed', String(button.dataset.quickProduct === product?.id));
  }
}

export function setupMarket(data, boxes, setupProducts, render, matchPrices) {
  setupFinder(data, setupProducts, render, matchPrices);
  setupPlaces(data, boxes, render);
  for (const [id, direction] of [['inspect-before',-1],['inspect-after',1]]) {
    get(id).onclick = () => {
      const slider = get('inspect');
      slider.value = Number(slider.value) + direction;
      slider.dispatchEvent(new Event('input'));
      slider.dispatchEvent(new Event('change'));
    };
  }
  get('share-prices').onclick = async () => {
    const url = new URL(location.href);
    const params = new URLSearchParams();
    for (const name of ['product','areas','from','through','unit','month']) {
      if (url.searchParams.has(name)) params.set(name, url.searchParams.get(name));
    }
    url.search = params;
    url.hash = 'plot';
    const feedback = get('share-feedback');
    try {
      await navigator.clipboard.writeText(url.href);
      feedback.textContent = 'Chart link copied. Your basket and personal prices stay out of the link.';
    } catch {
      const fallback = element('input');
      fallback.readOnly = true;
      fallback.value = url.href;
      fallback.setAttribute('aria-label', 'Chart link');
      feedback.replaceChildren('Copy the selected chart link.', fallback);
      fallback.select();
    }
  };
}
