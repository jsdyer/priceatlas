import {receipt} from '../basket.mjs';

export const opening = 'BC-NS-2026-10';

// A round needs one and only one solution among all six products. Never
// compare a missing subtotal, or count equality as reversing the order.
export function roundsFor({products, groups, months}) {
  if (products.length !== 6) return [];
  const byId = new Map(products.map(p => [p.id, p]));
  const items = new Map(products.map(p => [p.id, 1]));
  const codes = Object.keys(groups);
  const rounds = [];
  for (let index = months.length - 1; index >= 0; index--) {
    const rows = codes.map(code => ({code, ...receipt(items, byId, code, index)}))
      .filter(row => row.total !== null && [...row.lines.values()].every(v => v > 0));
    for (const [i, a] of rows.entries()) {
      for (const b of rows.slice(i + 1)) {
        if (a.total === b.total) continue;
        const [low, high] = a.total < b.total ? [a,b] : [b,a];
        const gap = high.total - low.total;
        const answers = products.filter(p => high.lines.get(p.id) - low.lines.get(p.id) > gap);
        if (answers.length !== 1) continue;
        const month = months[index], name = [low.code, high.code, month].join('-');
        rounds.push({name, month, low, high, answer:answers[0]});
      }
    }
  }
  return rounds;
}

export function choices(round, products) {
  if (round.name === opening) return ['eggs', 'apples', 'butter'].map(icon=>products.find(p=>p.icon===icon));
  // Keep the answer and both alternatives in the same places when shared.
  const n = [...round.name].reduce((a, s) => (a * 31 + s.charCodeAt(0)) >>> 0, 0);
  const others = products.filter(p => p !== round.answer);
  const first = others.splice(n % others.length, 1)[0];
  const picks = [first, others[(n >>> 5) % others.length]];
  picks.splice((n >>> 9) % 3, 0, round.answer);
  return picks;
}

export function playState(hash, rounds, products) {
  const params = new URLSearchParams(hash.slice(1));
  const key = params.get('basket') || opening;
  const match = rounds.find(r => r.name === key);
  const round = match || rounds.find(r => r.name === opening) || rounds[0];
  const removed = match && params.get('view') === 'answer'
    ? products.find(p => p.icon === params.get('drop')) || round.answer : null;
  return {round, removed, missing:!match && Boolean(hash)};
}

export function linkFor(round, removed) {
  const q = new URLSearchParams({basket:round.name, view:removed ? 'answer' : 'play'});
  if (removed && removed !== round.answer) q.set('drop', removed.icon);
  return '#' + q;
}

export function compare({low,high}, product) {
  const [left, right] = [low,high].map(row => row.total - (product ? row.lines.get(product.id) : 0));
  return {left, right, difference: right - left};
}

export function historyLink(data, round) {
  const month = round.month;
  const query = new URLSearchParams({
    areas:round.low.code + ',' + round.high.code,
    from:data.months[Math.max(0, data.months.indexOf(month)-4)], through:month, month,
    basket:data.products.map(p=>p.id+':1').join(',')
  });
  return '../?' + query + '#basket-timeline';
}
