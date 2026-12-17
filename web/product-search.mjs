// Match explicit package sizes against the published unit metadata. A 1 L
// search must never select a 1.89 L drink or a 1 kg package.
const measures = /(?:^|\s)(\d+(?:\.\d+)?|one|a)\s*(ml|millilit(?:re|er)s?|l|lit(?:re|er)s?|kg|kilograms?|g|grams?)\b(?:\s+of\b)?/gu;
const normal = text => text.normalize('NFD').replace(/\p{Diacritic}/gu, '')
  .toLocaleLowerCase('en-CA').replace(/(\d),(?=\d)/g, '$1.').replace(/,/g, ' ').trim();

export function searchProducts(products, query) {
  const sizes = [];
  let text = query.toLocaleLowerCase('en-CA')
    .replace(/\b([1-9]\d{0,2})[, ](\d{3})(?=\s*(?:ml|millilit(?:re|er)s?|g|grams?)\b)/g, '$1$2');
  text = normal(text);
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
  return products.filter(product =>
    (eggs===undefined || Number(product.name.match(/^Eggs?, (\d+) dozen$/i)?.[1])*12===eggs)
    && sizes.every(size => product.unit?.unit === size.unit && product.unit.quantity === size.quantity)
    && terms.every(term => normal(product.name).includes(term)));
}
