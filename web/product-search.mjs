// Match explicit package sizes against the published unit metadata. A 1 L
// search must never select a 1.89 L drink or a 1 kg package.
const measures = /(?:^|\s)(\d+(?:\.\d+)?|one|a)\s*(ml|millilit(?:re|er)s?|l|lit(?:re|er)s?|kg|kilograms?|g|grams?)\b(?:\s+of\b)?/gu;
const normal = text => text.normalize('NFD').replace(/\p{Diacritic}/gu, '')
  .toLocaleLowerCase('en-CA').replace(/(\d),(?=\d)/g, '$1.').replace(/,/g, ' ').trim();

// Match both forms of a whole word without broadening partial searches.
function singular(word) {
  if (word.endsWith('ies') && word !== 'cookies') return word.slice(0,-3)+'y';
  if (/(?:ches|shes|xes|sses|oes)$/.test(word)) return word.slice(0,-2);
  return word.endsWith('s') && !/(?:ss|us|is)$/.test(word) ? word.slice(0,-1) : word;
}

export function searchProducts(products, query) {
  const sizes = [];
  let text = query.toLocaleLowerCase('en-CA')
    .replace(/\b([1-9]\d{0,2})[, ](\d{3})(?=\s*(?:ml|millilit(?:re|er)s?|g|grams?)\b)/g, '$1$2');
  text = normal(text);
  // The published Canadian butter brick is labelled 454 g. This specific
  // shopper shorthand is not a general conversion or a fuzzy weight match.
  const butterBrick = /^(?:(?:1|one|a)\s*(?:lbs?|pounds?)\s+(?:of\s+)?butter|butter\s+(?:1|one|a)\s*(?:lbs?|pounds?))$/.test(text);
  if (butterBrick) text = '454 g butter';
  // Count an egg carton as an exact package. A search for 12 eggs
  // should find a dozen, while 18 eggs must not select it.
  let eggs;
  if (/\beggs?\b/.test(text)) {
    text = text.replace(/\b(?:carton|pack) of\s+/g,'').replace(/\b(?:one|a) dozen\b/g,'1 dozen')
      .replace(/\btwelve\b/g,'12').replace(/\beggs?\b/,'eggs');
    text = text.replace(/\b(\d+)(?:[ -]*(dozen|doz|pack|count|ct)\b)?(?:\s+of\b)?/, (_, n, kind) => {
      eggs=Number(n)*(kind?.startsWith('doz')?12:1);
      return ' ';
    });
  }
  const terms = text.replace(measures, (_, amount, unit) => {
    const quantity = amount === 'a' || amount === 'one' ? 1 : Number(amount);
    sizes.push({
      quantity: /^[mg]/.test(unit) ? quantity / 1000 : quantity,
      unit: /^[ml]/.test(unit) ? 'L' : 'kg',
    });
    return ' ';
  }).split(/\s+/).filter(Boolean);
  const words = terms.map(singular);
  const matches = [];
  for (const product of products) {
    if (butterBrick && !/^Butter,/i.test(product.name)) continue;
    if (eggs!==undefined && Number(product.name.match(/^Eggs?, (\d+) dozen$/i)?.[1])*12!==eggs) continue;
    if (!sizes.every(size => product.unit?.unit === size.unit && product.unit.quantity === size.quantity)) continue;
    const label = normal(product.name);
    const name = normal(product.name.split(',')[0]).split(/\s+/).map(singular);
    if (!terms.every((term,i) => name.includes(words[i]) || label.includes(term))) continue;
    // Prefer the grocery itself (apples over apple juice), then short
    // whole-word matches (white bread over crackers and crisp breads).
    // Leave equally ranked sizes and unfiltered lists in publication order.
    const whole = words.length && words.every(word => name.includes(word));
    const rank = whole ? name.length : Number.MAX_SAFE_INTEGER;
    matches.push({product, rank});
  }
  return matches.sort((a,b) => a.rank-b.rank).map(match => match.product);
}
