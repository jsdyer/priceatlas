// Match explicit package sizes against the published unit metadata. A 1 L
// search must never select a 1.89 L drink or a 1 kg package.
const measures = /(?:^|\s)(\d+(?:\.\d+)?|one|a)\s*(ml|millilit(?:re|er)s?|l|lit(?:re|er)s?|kg|kilograms?|g|grams?)\b(?:\s+of\b)?/gu;
const normal = text => text.normalize('NFD').replace(/\p{Diacritic}/gu, '')
  .toLocaleLowerCase('en-CA').replace(/(\d),(?=\d)/g, '$1.').replace(/,/g, ' ').trim();

export function searchProducts(products, query) {
  const sizes = [];
  const terms = normal(query).replace(measures, (_, amount, unit) => {
    const quantity = amount === 'a' || amount === 'one' ? 1 : Number(amount);
    sizes.push({
      quantity: /^[mg]/.test(unit) ? quantity / 1000 : quantity,
      unit: /^[ml]/.test(unit) ? 'L' : 'kg',
    });
    return ' ';
  }).split(/\s+/).filter(Boolean);
  return products.filter(product =>
    sizes.every(size => product.unit?.unit === size.unit && product.unit.quantity === size.quantity)
    && terms.every(term => normal(product.name).includes(term)));
}
