/** Published coverage of one product; never infer a price across missing months. */
export function observationRange(product, code, months) {
  const indexes = (product?.regions?.[code] ?? []).flatMap((value, index) => Number.isFinite(value) ? [index] : []);
  return { first: months[indexes[0]] ?? null, last: months[indexes.at(-1)] ?? null, count: indexes.length };
}

export function sharedIndexes(product, areas, indexes) {
  return areas.length ? indexes.filter(index => areas.every(code => Number.isFinite(product?.regions?.[code]?.[index]))) : [];
}

// A chart can start as soon as any selected series has a price. Each line
// still has its own gaps. Only the change and index calculations need overlap.
export function historySpan(product, areas, months) {
  const observed = months.filter((_, i) => areas.some(code => Number.isFinite(product?.regions?.[code]?.[i])));
  return observed.length ? {first: observed[0], last: observed.at(-1)} : null;
}
