import { subtractMonths } from './series.mjs';

// Always join by calendar month. Missing months must never shorten the interval.
export function annualChanges(data, area, month) {
  const previous = subtractMonths(month, 12);
  const start = data.months.indexOf(previous), end = data.months.indexOf(month);
  const rows = [];
  if (start >= 0 && end >= 0) for (const product of data.products) {
    const prices = product.regions[area];
    const before = prices?.[start], after = prices?.[end];
    if (!Number.isFinite(before) || before <= 0 || !Number.isFinite(after) || after < 0) continue;
    rows.push({id:product.id, name:product.name, before, after, change:100*(after-before)/before});
  }
  rows.sort((a,b)=>b.change-a.change || a.name.localeCompare(b.name,'en-CA'));
  const higher = rows.filter(r=>r.change>0);
  const lower = rows.filter(r=>r.change<0).sort((a,b)=>a.change-b.change);
  return {previous, rows, higher, lower, same:rows.length-higher.length-lower.length};
}
