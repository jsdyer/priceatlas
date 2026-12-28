// Money is in thousandths of a Canadian dollar. Never rank rounded totals.
export const cents = n => (Math.abs(n) / 10).toFixed(1) + "¢";
export const exact = n => "$" + (n / 1000).toFixed(3);
export const cashLabel = n => "$" + (n / 1000).toFixed(n % 1000 ? 2 : 0);

export function challenge(family, config, year, picks = []) {
  if (!Object.hasOwn(family.budget, year)) year = config.start;
  const { food, total, monthlyRent } = family.budget[year];
  const prices = family.periods[year], cash = config.cash[year], available = cash - total;
  if (!Number.isSafeInteger(cash) || available <= 0 || food <= 0 || total <= food)
    throw new Error("Check weekly budget assumptions");
  const ids = Object.keys(family.items);
  const pairs = [];
  for (const [i, id] of ids.entries()) {
    const price = prices[id]?.[0];
    if (!Number.isSafeInteger(price) || price <= 0) throw new Error("Missing price");
    for (const other of ids.slice(0, i)) {
      const cost = price + prices[other][0];
      if (cost <= available) pairs.push({ cost, keys: [other, id] });
    }
  }
  if (!pairs.length) throw new Error("No affordable pair");
  const best = pairs.sort((a,b) => b.cost - a.cost)[0];
  const chosen = picks.length <= 2 && new Set(picks).size === picks.length &&
    picks.every(k => ids.includes(k)) ? picks : [];
  const spent = chosen.reduce((sum, k) => sum + prices[k][0], 0);
  const left = available - spent;
  const stars = chosen.length !== 2 || left < 0 ? 0 :
    spent === best.cost ? 3 : best.cost - spent <= 50 ? 2 : 1;
  return { year, prices, cash, total, food, other: total - food, monthlyRent,
    available, chosen, spent, left, stars, best };
}

export function toggle(chosen, key) {
  if (chosen.includes(key)) return chosen.filter(k => k !== key);
  return [...chosen.slice(-1), key];
}
